/**
 * Touch-target policy helpers.
 *
 * Several skins want visually compact controls (a 34dp comic chip, a 30dp
 * icon button) while §4 of the redesign plan still demands a 44dp touch
 * target. Rather than inflating the pixels — which would break the prototype's
 * look — the shortfall is added as `hitSlop`, computed from tokens so no
 * component invents a magic number.
 */
import { useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, AppState } from 'react-native';
import { useTheme } from '../theme/ThemeContext';

export interface HitSlop {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

/** Symmetric vertical padding that pads `visualHeight` up to the touch floor. */
export function useVerticalHitSlop(visualHeight: number): HitSlop {
  const { theme } = useTheme();
  const pad = Math.max(0, Math.ceil((theme.touch.min - visualHeight) / 2));
  return useMemo(() => ({ top: pad, bottom: pad, left: pad, right: 0 }), [pad]);
}

/**
 * Honours the system "remove animations" setting. Presentation only: a reduced
 * motion user still sees every result, just without the movement.
 */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(true);
  useEffect(() => {
    let live = true;
    const sync = () => {
      void AccessibilityInfo.isReduceMotionEnabled()
        .then(on => { if (live) setReduced(on); })
        .catch(() => undefined);
    };
    sync();
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', on => { if (live) setReduced(on); });
    const appSub = AppState.addEventListener('change', state => {
      if (state === 'active') sync();
    });
    return () => {
      live = false;
      sub.remove();
      appSub.remove();
    };
  }, []);
  return reduced;
}
