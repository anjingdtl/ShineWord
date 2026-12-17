/**
 * DiceResult — what the engine already decided, made readable.
 *
 * The values come from the persisted RollRecord. Nothing here rolls, guesses
 * or delays: the settle has already happened by the time this renders, and the
 * reveal only fades in a result that is already true (mobile-ux §04「决定以后」).
 */
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import type { CommittedScene } from '../../../../../src/application/campaign/decisionProjection';
import { useTheme } from '../../theme';
import { typeStyle } from '../../components/typography';
import { useReducedMotion } from '../../components/a11y';

type Dice = NonNullable<CommittedScene['dice']>;

const VERDICT: Record<Dice['grade'], string> = {
  severe_failure: '严重失败',
  failure: '失败',
  success: '成功',
  full_success: '大成功',
};

export function DiceResult({ dice }: { dice: Dice }): React.JSX.Element {
  const { theme: t } = useTheme();
  const reduced = useReducedMotion();
  const [open, setOpen] = useState(false);
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduced) {
      progress.setValue(1);
      return;
    }
    Animated.timing(progress, { toValue: 1, duration: 250, useNativeDriver: true }).start();
  }, [progress, reduced]);
  const passed = dice.highest >= dice.difficulty;
  const verdict = VERDICT[dice.grade];
  return (
    <Animated.View
      style={{
        opacity: progress,
        transform: [{ scale: progress.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) }],
        gap: t.space.xs,
      }}>
      <View style={[styles.line, { gap: t.space.sm }]}>
        {dice.rolls.map((value, index) => (
          <View
            key={`${index}-${value}`}
            style={[styles.die, { backgroundColor: t.die.fill, borderRadius: t.radius.sm }]}>
            <Text style={[typeStyle(t, t.type.choice), { color: t.die.text }]}>{value}</Text>
          </View>
        ))}
        <Text style={[typeStyle(t, t.type.cost), { color: t.text.primary, flexShrink: 1 }]}>
          取最高 {dice.highest} ·{' '}
          <Text style={{ color: passed ? t.semanticText.good : t.semanticText.bad }}>{verdict}</Text>
        </Text>
      </View>
      <Pressable
        onPress={() => setOpen(value => !value)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={open ? '收起骰式' : '看骰式'}
        style={styles.toggle}>
        <Text style={[typeStyle(t, t.type.note), { color: t.text.secondary }]}>
          {open
            ? `掷 ${dice.diceCount} 枚 ${dice.dieSides} 面骰，取最高。达到 ${dice.difficulty} 点就成功。`
            : '看骰式'}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
  die: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  // Measured 39×48 dp on a 360 dp phone before this floor; both sides now reach 48 dp.
  toggle: { alignSelf: 'flex-start', minHeight: 48, minWidth: 48, paddingHorizontal: 12, justifyContent: 'center' },
});
