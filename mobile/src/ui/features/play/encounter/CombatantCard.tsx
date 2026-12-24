import React from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { FadeInUp, ZoomIn, SlideInLeft, BounceIn } from 'react-native-reanimated';
import { Info, Crosshair, Compass, Scan, CircleDot } from 'lucide-react-native';
import { useTheme } from '../../../theme';
import { Portrait } from '../../story/StoryTheater';
import { usePerformance } from '../../harbor/QuayResponse';
import type { EncounterView } from '../../../../runtime';
type Actor = EncounterView['actors'][number];

export function CombatantCard({
  actor,
  locked,
  onInfo,
  onSelect,
  lost,
}: {
  actor: Actor;
  locked: boolean;
  onInfo: () => void;
  onSelect: () => void;
  lost?: number;
}) {
  const { theme: t } = useTheme();
  const { scale } = usePerformance();
  const { reticleStyle, hitFx } = t.battle;
  const Aim = { seal_ring: CircleDot, compass_ring: Compass, crosshair_bold: Crosshair, hud_bracket: Scan }[
    reticleStyle
  ];
  const burst = { ink_splash: ZoomIn, spark_flash: BounceIn, impact_lines: FadeInUp, glitch_shift: SlideInLeft }[
    hitFx
  ];
  const color = actor.side === 'hostile' ? t.semanticText.bad : t.semanticText.good;
  const label =
    actor.name +
    ' · ' +
    actor.hp +
    '/' +
    actor.maxHp +
    (actor.conditions.includes('disabled') ? ' 失能' : actor.actedThisRound ? ' 已动' : '');
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <Pressable
        testID={'pawn-' + actor.actorId}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ selected: locked }}
        onLongPress={onInfo}
        onPress={onSelect}
        style={{ minHeight: 48, minWidth: 48, flex: 1, alignItems: 'center' }}
      >
        <Portrait name={actor.name} size={39} />
        {locked ? (
          <View pointerEvents="none" style={{ position: 'absolute', top: -4 }}>
            <Aim color={t.accent.primary} size={48} strokeWidth={2.5} />
          </View>
        ) : null}
        <View style={{ height: 5, width: '95%', backgroundColor: t.bg.sunken }}>
          <View
            style={{
              height: 5,
              width: `${Math.max(0, Math.min(100, (100 * actor.hp) / Math.max(actor.maxHp, 1)))}%`,
              backgroundColor: color,
            }}
          />
        </View>
        <Text style={{ fontSize: 13, lineHeight: 20, color: t.onRaised.primary, textAlign: 'center' }}>
          {label}
        </Text>
      </Pressable>
      <Pressable
        onPress={onInfo}
        accessibilityRole="button"
        accessibilityLabel={'查看' + actor.name + '角色卡'}
        style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}
      >
        <Info size={20} color={t.accentText} />
      </Pressable>
      {lost ? (
        <Animated.View
          pointerEvents="none"
          entering={scale ? burst.duration(180 * scale) : undefined}
          style={{ position: 'absolute', top: 0, right: 5, backgroundColor: t.bg.raised, borderRadius: 8 }}
        >
          <Text style={{ fontFamily: t.font.numeric, fontSize: 22, fontWeight: '800', color: t.semanticText.bad }}>
            −{lost}
          </Text>
        </Animated.View>
      ) : null}
    </View>
  );
}
