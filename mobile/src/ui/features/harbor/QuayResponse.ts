import { useEffect, useState } from 'react';
import { useReducedMotion } from '../../components/a11y';
import { useTheme } from '../../theme';
import { NativeModules } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { recordStartupEvent, readStartupTrace } from '../../../../../src/application/observability/startupTrace';
import type { Page } from '../story/types';

const key = 'shineword.harbor-feedback.v1';
export async function readResponse() {
  const value = await AsyncStorage.getItem(key);
  return (enabled = value === 'on');
}
export async function setResponse(on: boolean) {
  await AsyncStorage.setItem(key, on ? 'on' : 'off');
  enabled = on;
}
/** Never announce dice until the next committed page is actually readable. */
export function reportPage(page: Page, started: number | undefined, cues: boolean, activePack: string) {
  if (!started) {
    const opening = [...readStartupTrace()].reverse().find((e) => e.name === 'quay_open');
    recordStartupEvent('quay_ready', {
      resume: !!opening?.fields.resume,
      step: page.version,
      canPlay: page.steps.length > 0,
      recovering: page.recoveryOnly,
    });
    return;
  }
  recordStartupEvent('quay_result', {
    step: page.version,
    elapsedMs: Math.round(Date.now() - started),
    rolled: !!page.previous?.dice,
    finished: !!page.story.end,
  });
  if (cues && !page.previous?.dice) playCue('tap', activePack);
}

let enabled = false;
export type Rhythm = 'cinema' | 'crisp' | 'instant';
type Cue = 'tap' | 'roll_tick' | 'success' | 'crit' | 'fail' | 'gain' | 'hit' | 'charge_tick';
const rhythmKey = 'shineword.stage.rhythm';
let pace: Rhythm = 'cinema';
const listeners = new Set<(value: Rhythm) => void>();
let loaded: Promise<void> | undefined;
function publish(next: Rhythm) {
  pace = next;
  listeners.forEach((fn) => fn(next));
}
export async function setRhythm(value: Rhythm) {
  await loaded;
  await AsyncStorage.setItem(rhythmKey, value);
  publish(value);
}
export function playCue(kind: Cue, pack: string, weight = 1) {
  if (!enabled) return;
  try {
    const bridge = NativeModules.ShineWordResponse;
    bridge?.playCue(pack, kind);
    bridge?.haptic(
      kind === 'hit'
        ? 'heavy'
        : kind === 'fail'
          ? 'error'
          : kind === 'crit' || kind === 'success'
            ? 'success'
            : kind === 'gain' || kind === 'roll_tick'
              ? 'medium'
              : 'light',
      weight,
    );
  } catch {
    /* Feedback is optional. */
  }
}
export function usePerformance() {
  const { theme: t } = useTheme();
  const reduced = useReducedMotion();
  const [rhythm, update] = useState(pace);
  useEffect(() => {
    listeners.add(update);
    update(pace);
    loaded ??= Promise.all([readResponse(), AsyncStorage.getItem(rhythmKey)])
      .then(([, value]) => {
        if (value === 'crisp' || value === 'instant' || value === 'cinema') publish(value);
      })
      .catch(() => undefined);
    return () => {
      listeners.delete(update);
    };
  }, []);
  return {
    rhythm,
    reduced,
    scale: reduced || rhythm === 'instant' ? 0 : rhythm === 'crisp' ? 0.5 : 1,
    cue: (kind: Cue) => playCue(kind, t.audio.packId, t.audio.hapticWeight),
  };
}
