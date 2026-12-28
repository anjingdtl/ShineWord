import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import Animated, {
  Easing,
  cancelAnimation,
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withDelay,
  withSpring,
} from 'react-native-reanimated';
import type { CommittedScene } from '../../../../../src/application/campaign/decisionProjection';
import { useTheme } from '../../theme';
import { STAMP_PATHS } from '../../theme/ornaments/specs';
import { typeStyle } from '../../components/typography';
import { Card } from '../../components/Card';
import { usePerformance } from '../harbor/QuayResponse';

type Dice = Pick<
  NonNullable<CommittedScene['dice']>,
  'rolls' | 'highest' | 'grade' | 'difficulty' | 'diceCount'
> & { dieSides: number };
const verdict = { severe_failure: '严重失败', failure: '失败', success: '成功', full_success: '大成功' };

export function DiceResult({ dice, animate = false }: { dice: Dice; animate?: boolean }) {
  const { theme: t } = useTheme();
  const { scale, cue } = usePerformance();
  const [open, setOpen] = useState(false);
  const duration = animate ? 900 * scale : 0;
  const roll = useSharedValue(duration ? 0 : 1),
    stamp = useSharedValue(duration ? 0 : 1);
  const { shape, stampKind, rollEasing, stampLabels } = t.dice;
  const comic = stampKind === 'comic_burst',
    wax = stampKind === 'wax_seal',
    holo = stampKind === 'holo_frame';
  const passed = dice.grade === 'full_success' || dice.grade === 'success';
  const color = passed ? t.semanticText.good : t.semanticText.bad;
  useEffect(() => {
    if (!duration) {
      cancelAnimation?.(roll);
      cancelAnimation?.(stamp);
      roll.value = 1;
      stamp.value = 1;
      return;
    }
    cue('roll_tick');
    roll.value = withTiming(1, {
      duration: duration * 0.74,
      easing: Easing.out(
        rollEasing === 'organic'
          ? Easing.cubic
          : rollEasing === 'weighted'
            ? Easing.bounce
            : rollEasing === 'snappy'
              ? Easing.exp
              : Easing.linear,
      ),
    });
    stamp.value = withDelay(duration * 0.74, withSpring(1, { duration: duration * 0.26, dampingRatio: 0.62 }));
    const timer = setTimeout(
      () => cue(dice.grade === 'full_success' ? 'crit' : passed ? 'success' : 'fail'),
      duration * 0.74,
    );
    return () => {
      clearTimeout(timer);
      cancelAnimation?.(roll);
      cancelAnimation?.(stamp);
    };
  }, [duration, dice.grade]);
  const faces = useAnimatedStyle(() => ({
    transform: [
      { perspective: 420 },
      { rotateX: (1 - roll.value) * (holo ? 0 : 720) + 'deg' },
      { translateY: -(1 - roll.value) * 16 },
      { scale: 0.76 + 0.24 * roll.value },
    ],
    opacity: holo ? (Math.floor(roll.value * 10) % 2 ? 0.35 : 1) : 1,
  }));
  const impact = useAnimatedStyle(() => ({
    opacity: stamp.value,
    transform: [{ scale: 1.7 - 0.7 * stamp.value }, { rotate: holo ? '0deg' : comic ? '-5deg' : '-3deg' }],
  }));
  return (
    <Card padding={8}>
      <View
        style={{
          gap: 4,
          paddingLeft: 8,
          borderLeftWidth: shape === 'carved_cube' ? 3 : 0,
          borderColor: t.accent.primary,
        }}
      >
        <Text style={[typeStyle(t, t.type.note), { color: t.accentText }]}>目标 ≥ {dice.difficulty} · 取最高</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          {dice.rolls.map((value, i) => (
            <Animated.View
              key={i}
              style={[
                faces,
                {
                  minWidth: 44,
                  minHeight: 44,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: wax ? 24 : holo ? 0 : 6,
                  borderWidth: 3,
                  borderColor: value === dice.highest ? t.accent.primary : t.bg.raised,
                  backgroundColor: t.die.fill,
                },
              ]}
            >
              {wax ? (
                <Svg width="100%" height="100%" style={StyleSheet.absoluteFill} viewBox="0 0 100 100">
                  <Path
                    d={STAMP_PATHS.faceted_poly}
                    stroke={t.die.text}
                    strokeWidth={2.5}
                    strokeOpacity={0.34}
                    fillOpacity={0}
                  />
                  <Path
                    d={STAMP_PATHS.faceted_bevel}
                    stroke={t.die.text}
                    strokeWidth={1.6}
                    strokeOpacity={0.26}
                    fillOpacity={0}
                  />
                </Svg>
              ) : null}
              <Text
                style={{
                  color: t.die.text,
                  fontFamily: t.font.numeric,
                  fontVariant: ['tabular-nums'],
                  fontSize: 22,
                  fontWeight: '800',
                }}
              >
                {value}
              </Text>
            </Animated.View>
          ))}
          <Animated.View
            accessible
            accessibilityLabel={verdict[dice.grade] + '，最高 ' + dice.highest}
            style={[
              impact,
              {
                minHeight: 48,
                borderRadius: wax ? 60 : 3,
                borderWidth: comic ? 0 : wax ? 3 : dice.grade === 'full_success' ? 4 : 2,
                borderColor: wax || holo ? color : t.accent.primary,
                backgroundColor: wax ? t.bg.overlay : undefined,
                justifyContent: 'center',
                alignItems: 'center',
                maxWidth: '100%',
              },
            ]}
          >
            {wax ? (
              <View
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  top: 4,
                  right: 4,
                  bottom: 4,
                  left: 4,
                  borderRadius: 56,
                  borderWidth: 1.5,
                  borderColor: color,
                  opacity: 0.72,
                }}
              />
            ) : null}
            {comic ? (
              <View pointerEvents="none" style={StyleSheet.absoluteFill}>
                <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
                  <Path
                    d={STAMP_PATHS.comic_burst}
                    fill={t.accent.tertiary}
                    stroke={t.border.color}
                    strokeWidth={3}
                  />
                </Svg>
              </View>
            ) : null}
            <View
              style={{
                paddingHorizontal: comic ? 20 : wax ? 18 : 10,
                paddingVertical: comic ? 14 : wax ? 10 : 8,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text
                style={[
                  typeStyle(t, t.type.choice),
                  { fontWeight: '800', color: comic ? t.onRaised.primary : color },
                ]}
              >
                {stampLabels[dice.grade]}
              </Text>
            </View>
          </Animated.View>
        </View>
        <Pressable
          onPress={() => setOpen(!open)}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityLabel={open ? '收起骰式' : '看骰式'}
          style={{ minWidth: 48, minHeight: 48, justifyContent: 'center' }}
        >
          <Text style={[typeStyle(t, t.type.note), { color: t.onRaised.secondary }]}>
            {open
              ? `掷 ${dice.diceCount} 枚 ${dice.dieSides} 面骰，取最高。达到 ${dice.difficulty} 点就成功。`
              : `最高 ${dice.highest} · ${verdict[dice.grade]}  〉看骰式`}
          </Text>
        </Pressable>
      </View>
    </Card>
  );
}
