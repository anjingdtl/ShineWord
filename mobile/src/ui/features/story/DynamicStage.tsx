import React from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn, FadeOut, ZoomIn, useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { Backpack } from 'lucide-react-native';
import { useTheme, ScanlineOverlay } from '../../theme';
import { typeStyle } from '../../components/typography';
import { usePerformance } from '../harbor/QuayResponse';
import { SceneArt, type SceneId } from './SceneArt';
import { StageParticles } from './StageParticles';
import { Portrait } from './StoryTheater';

export function stageBudget(height: number, font: number, compact: boolean) {
  if (font >= 1.6) return compact ? 64 : 68;
  if (compact) return font >= 1.3 ? 60 : height >= 800 ? 58 : 56;
  if (font >= 1.3) return Math.round(Math.min(150, Math.max(132, height * 0.19)));
  if (height < 700) return Math.round(Math.min(156, Math.max(140, height * 0.23)));
  if (height < 800) return Math.round(Math.min(205, Math.max(188, height * 0.27)));
  return Math.round(Math.min(255, Math.max(225, height * 0.27)));
}
export function DynamicStage(p: {
  scene: SceneId;
  mood?: string;
  portraitSlot?: number;
  compact: boolean;
  paused: boolean;
  header: React.ReactNode;
  actor?: string;
  status?: string;
  remaining?: number;
  count?: number;
  onStatus: () => void;
  onBag: () => void;
  battle?: React.ReactNode;
  instant?: boolean;
  /** Fixed banner height override when embedded inside an outer scroll view. */
  heightOverride?: number;
}) {
  const { theme: t } = useTheme();
  const { height, fontScale } = useWindowDimensions();
  const rhythm = usePerformance();
  const scale = p.instant ? 0 : rhythm.scale;
  const full = stageBudget(height, fontScale, false);
  const budget = p.heightOverride ?? stageBudget(height, fontScale, p.compact);
  const style = useAnimatedStyle(() => ({
    minHeight: p.heightOverride != null ? budget : withTiming(budget, { duration: 210 * scale }),
  }));
  const comic = t.dice.shape === 'comic_block';
  const cell = t.dice.shape === 'holo_counter';
  const coin = t.dice.shape === 'faceted_poly';
  const chip = {
    minHeight: 48,
    minWidth: 48,
    paddingHorizontal: 8,
    backgroundColor: comic ? t.accent.tertiary : t.stage.hudBackdrop,
    borderColor: comic ? t.border.color : t.accentOnBase,
    borderWidth: comic ? 2 : 1,
    borderRadius: coin ? 28 : t.radius.sm,
    transform: [{ rotate: comic ? '-1.5deg' : '0deg' }],
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 5,
  };
  const color = comic ? t.onRaised.primary : t.text.primary;
  if (p.battle)
    return (
      <View>
        {p.header}
        {p.battle}
      </View>
    );
  return (
    <Animated.View style={[style, { overflow: 'hidden', backgroundColor: t.bg.sunken }]}>
      <Animated.View
        key={p.scene + (p.mood ?? '')}
        style={StyleSheet.absoluteFill}
        entering={scale ? FadeIn.duration(350 * scale) : undefined}
        exiting={scale ? FadeOut.duration(350 * scale) : undefined}
      >
        <SceneArt
          mood={p.mood}
          scene={p.scene}
          height={budget}
          testID={p.scene.startsWith('ending') ? 'ending-art' : 'story-art'}
        />
      </Animated.View>
      <StageParticles paused={p.paused || p.compact || fontScale >= 1.6} height={full} />
      {t.effects.scanlines ? <ScanlineOverlay /> : null}
      {p.header}
      {!p.compact && fontScale < 1.6 ? (
        <View style={{ flexGrow: 1, justifyContent: 'flex-end', padding: 7 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {p.actor ? (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  backgroundColor: t.stage.hudBackdrop,
                  paddingRight: 8,
                  gap: 6,
                  borderRadius: 24,
                  flexShrink: 1,
                }}
              >
                <Portrait slot={p.portraitSlot} name={p.actor} size={36} />
                <Text style={[typeStyle(t, t.type.note), { color: t.text.primary, flexShrink: 1 }]}>
                  {p.actor}
                </Text>
              </View>
            ) : null}
            <View style={{ flexGrow: 1 }} />
            <Animated.View
              key={p.status}
              entering={scale ? ZoomIn.duration(220 * scale) : undefined}
              style={{ flexShrink: 1 }}
            >
              <Pressable
                testID="quay-remaining"
                accessibilityRole="button"
                accessibilityLabel={p.status + '，查看目标与状态'}
                onPress={p.onStatus}
                style={chip}
              >
                {p.remaining != null
                  ? [0, 1, 2].map((i) => (
                      <View
                        key={i}
                        style={{
                          width: coin ? 12 : 7,
                          height: coin ? 12 : cell ? 16 : 21,
                          backgroundColor: comic ? t.border.color : coin ? t.accent.primary : t.die.fill,
                          opacity: i < p.remaining! ? 1 : 0.22,
                          borderRadius: coin ? 8 : cell ? 0 : 2,
                        }}
                      />
                    ))
                  : null}
                <Text style={[typeStyle(t, t.type.note), { fontFamily: t.font.numeric, color, flexShrink: 1 }]}>
                  {p.status}
                </Text>
              </Pressable>
            </Animated.View>
            <Pressable
              onPress={p.onBag}
              testID="stage-bag"
              accessibilityRole="button"
              accessibilityLabel={'查看行囊 ' + (p.count ?? '')}
              style={chip}
            >
              <Backpack size={19} color={color} />
              <Text style={[typeStyle(t, t.type.note), { color }]}>{p.count ?? '行囊'}</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </Animated.View>
  );
}
