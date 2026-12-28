import React from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { FadeInUp, ZoomIn, SlideInLeft, BounceIn } from 'react-native-reanimated';
import { Info, Crosshair, Compass, Scan, CircleDot } from 'lucide-react-native';
import { useTheme } from '../../../theme';
import { typeStyle } from '../../../components/typography';
import { Portrait } from '../../story/StoryTheater';
import { usePerformance } from '../../harbor/QuayResponse';
import type { EncounterView } from '../../../../runtime';
type Actor = EncounterView['actors'][number];

export function CombatantCard({
  actor,
  slot,
  locked,
  onInfo,
  onSelect,
  lost,
}: {
  actor: Actor;
  slot?: number;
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
  const status = actor.conditions.includes('disabled') ? '失能' : actor.actedThisRound ? '已动' : '';
  const label =
    actor.name + ' · 气血 ' + actor.hp + '/' + actor.maxHp + (status ? ' · ' + status : '');
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingVertical: 2 }}>
      <Pressable
        testID={'pawn-' + actor.actorId}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ selected: locked }}
        onLongPress={onInfo}
        onPress={onSelect}
        style={{ flex: 1, minHeight: 48, minWidth: 48, flexDirection: 'row', alignItems: 'center', gap: 6 }}
      >
        <View style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
          <Portrait name={actor.name} slot={slot} size={32} />
          {locked ? (
            <View pointerEvents="none" style={{ position: 'absolute', top: -2, left: -2, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
              <Aim color={t.accent.primary} size={42} strokeWidth={2.5} />
            </View>
          ) : null}
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
          <Text style={[typeStyle(t, t.type.note), { color: t.onRaised.primary, fontWeight: '700' }]}>
            {actor.name}
          </Text>
          <Text style={[typeStyle(t, t.type.note), { color: t.onRaised.secondary, fontFamily: t.font.numeric }]}>
            {actor.hp}/{actor.maxHp}{status ? ` · ${status}` : ''}
          </Text>
          <View style={{ height: 3, width: '100%', marginTop: 1, backgroundColor: t.bg.sunken }}>
            <View
              style={{
                height: 3,
                width: `${Math.max(0, Math.min(100, (100 * actor.hp) / Math.max(actor.maxHp, 1)))}%`,
                backgroundColor: color,
              }}
            />
          </View>
        </View>
      </Pressable>
      <Pressable
        onPress={onInfo}
        accessibilityRole="button"
        accessibilityLabel={'查看' + actor.name + '角色卡'}
        style={{ width: 48, height: 48, minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}
      >
        <Info size={20} color={t.accentText} />
      </Pressable>
      {lost ? (
        <Animated.View
          pointerEvents="none"
          testID={'damage-float-' + actor.actorId}
          entering={scale ? burst.duration(180 * scale) : undefined}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            paddingHorizontal: 5,
            paddingVertical: 1,
            borderWidth: 1,
            borderColor: t.semanticText.bad,
            backgroundColor: t.bg.raised,
            borderRadius: 8,
          }}
        >
          <Text style={{ fontFamily: t.font.numeric, fontSize: 18, lineHeight: 22, fontWeight: '800', color: t.semanticText.bad }}>
            −{lost}
          </Text>
        </Animated.View>
      ) : null}
    </View>
  );
}
