/**
 * ChoiceList — the only place a story screen offers something to do.
 *
 * A row is one of three kinds and must look different before it is touched
 * (mobile-ux §04「风险信息怎么写」):
 *   direct  — one tap executes. Diamond marker, no trailing label.
 *   preview — one tap expands the risk in place. Trailing label says so.
 *   blocked — cannot be done now; says what is missing, never tappable.
 *
 * The expanded body renders under the row it belongs to, inside the same
 * scroll flow, so the player keeps the context they were comparing.
 */
import React, { useEffect, useRef } from 'react';
import Animated, { FadeInUp, useSharedValue, useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { Card } from '../../components/Card';
import { usePerformance } from '../harbor/QuayResponse';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../theme';
import { typeStyle } from '../../components/typography';
import { Button } from '../../components/Button';

export type ChoiceMode = 'direct' | 'preview' | 'blocked';

export function ChoiceRow(props: {
  testID: string;
  title: string;
  cost: string;
  mode: ChoiceMode;
  /** Trailing label for a row that needs a second, separate decision. */
  leading?: React.ReactNode;
  marker?: string;
  badges?: string[];
  order?: number;
  expanded?: boolean;
  disabled?: boolean;
  onPress: () => void;
  children?: React.ReactNode;
}): React.JSX.Element {
  const { theme: t } = useTheme();
  const { scale, cue } = usePerformance();
  const comic = !!t.effects.cardShadow;
  const blocked = props.mode === 'blocked';
  const disabled = blocked || props.disabled === true;
  const spoken = blocked
    ? `${props.title}。暂不可做：${props.cost}`
    : props.expanded
      ? `${props.title}。${props.cost}。已展开，点按收起，尚未执行`
      : props.mode === 'preview'
        ? `${props.title}。${props.cost}。${props.marker ?? '看风险'}。点按展开，尚未执行`
        : `${props.title}。${props.cost}。点按即执行`;
  return (
    <Animated.View
      entering={scale ? FadeInUp.delay((props.order ?? 0) * 40 * scale).duration(180 * scale) : undefined}
    >
      <Card unpadded>
        <Pressable
          testID={props.testID}
          accessibilityRole="button"
          accessibilityLabel={spoken}
          accessibilityState={{ disabled, expanded: props.expanded === true }}
          disabled={disabled}
          onPress={() => {
            cue('tap');
            props.onPress();
          }}
          style={({ pressed }) => [
            styles.row,
            {
              paddingHorizontal: 12,
              borderRadius: t.radius.md,
              borderWidth: comic ? 0 : 1,
              borderColor: props.expanded ? t.accent.primary : t.stage.outline,
            },
            pressed && scale
              ? comic
                ? { transform: [{ translateX: 2 }, { translateY: 2 }] }
                : { transform: [{ scale: 0.97 }] }
              : null,
          ]}
        >
          {props.leading ??
            (props.expanded ? (
              <View style={[styles.bar, { backgroundColor: t.accent.primary }]} />
            ) : blocked ? null : (
              <View style={[styles.diamond, { backgroundColor: t.accent.primary }]} />
            ))}
          <View style={styles.text}>
            <View style={styles.titleLine}>
              <Text
                style={[
                  typeStyle(t, t.type.choice),
                  { color: t.onRaised.primary, fontWeight: comic ? '800' : '600', flexShrink: 1 },
                ]}
              >
                {props.title}
              </Text>
              {(props.badges?.length ? props.badges : props.marker ? [props.marker] : []).map((badge) => (
                <View
                  key={badge}
                  style={[
                    styles.marker,
                    {
                      borderColor: t.stage.outline,
                      backgroundColor: comic ? t.accent.tertiary : t.bg.overlay,
                    },
                  ]}
                >
                  <Text
                    numberOfLines={1}
                    style={[
                      typeStyle(t, t.type.note),
                      {
                        color: t.accentText,
                        paddingHorizontal: 2,
                      },
                      /\d/.test(badge)
                        ? { fontFamily: t.font.numeric, fontVariant: ['tabular-nums'] }
                        : null,
                    ]}
                  >
                    {badge}
                  </Text>
                </View>
              ))}
            </View>
            {!!props.cost && (
              <Text style={[typeStyle(t, t.type.cost), { color: t.onRaised.secondary }]}>{props.cost}</Text>
            )}
          </View>
        </Pressable>
        {props.expanded ? props.children : null}
      </Card>
    </Animated.View>
  );
}

export interface PreviewLine {
  text: string;
  /** `accent` marks the number or resource the player is about to spend. */
  tone?: 'accent' | 'normal';
}

/**
 * The body of an expanded row. `confirm` sits to the right of `收起`, never
 * under the coordinate the row itself was tapped at, and it stays inert for a
 * moment after opening so a double tap cannot fall through into a commit.
 */
export function InlinePreview(props: {
  lines: PreviewLine[];
  probability?: number;
  note?: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCollapse: () => void;
  busy?: boolean;
  confirmTestID?: string;
  collapseTestID?: string;
}): React.JSX.Element {
  const { theme: t } = useTheme();
  const { scale, cue } = usePerformance();
  const amount = useSharedValue(0);
  const charge = useAnimatedStyle(() => ({ width: (amount.value * 100 + '%') as `${number}%` }));
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const openedAt = useRef(Date.now());
  const longPressFired = useRef(false);
  const submittedOnce = useRef(false);
  const stop = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    amount.value = 0;
  };
  useEffect(() => stop, []);
  const submit = () => {
    if (props.busy || submittedOnce.current) return;
    submittedOnce.current = true;
    stop();
    props.onConfirm();
  };
  const onTapConfirm = () => {
    // 260ms anti-double-tap guard lives inside InlinePreview itself so every
    // caller (online, offline, fallback) is protected even on bare onPress().
    if (Date.now() - openedAt.current < 260) return;
    if (longPressFired.current) return;
    submit();
  };
  return (
    <View style={[styles.preview, { gap: t.space.xs }]}>
      {props.probability != null ? (
        <View
          accessibilityLabel={'成功率 ' + Math.round(props.probability * 100) + '%'}
          style={{ height: 8, backgroundColor: t.bg.base, flexDirection: 'row' }}
        >
          <View style={{ width: `${props.probability * 100}%`, backgroundColor: t.accent.primary }} />
          {t.effects.clipCorner
            ? Array.from({ length: 9 }, (_, i) => (
                <View
                  key={i}
                  style={{
                    position: 'absolute',
                    left: `${10 * (1 + i)}%`,
                    height: 8,
                    width: 2,
                    backgroundColor: t.bg.raised,
                  }}
                />
              ))
            : null}
        </View>
      ) : null}
      {props.lines.map((line, index) => (
        <Text
          key={`${index}-${line.text}`}
          style={[
            typeStyle(t, line.tone === 'accent' ? t.type.choice : t.type.cost),
            { color: line.tone === 'accent' ? t.accentText : t.onRaised.primary },
          ]}
        >
          {line.text}
        </Text>
      ))}
      {props.note ? (
        <Text style={[typeStyle(t, t.type.note), { color: t.onRaised.secondary }]}>{props.note}</Text>
      ) : null}
      <View style={[styles.actions, { gap: t.space.md, marginTop: t.space.xs }]}>
        <Button
          label="收起"
          variant="secondary"
          testID={props.collapseTestID ?? 'preview-collapse'}
          disabled={props.busy}
          onPress={props.onCollapse}
          style={styles.collapse}
        />
        <View style={{ flex: 1 }}>
          <Button
            label={props.confirmLabel}
            testID={props.confirmTestID ?? 'preview-confirm'}
            disabled={props.busy}
            onPressIn={() => {
              longPressFired.current = false;
              stop();
              if (scale) {
                amount.value = withTiming(1, { duration: 450 });
                timers.current = [70, 210, 350].map((ms) => setTimeout(() => cue('charge_tick'), ms));
              }
            }}
            onPressOut={stop}
            onLongPress={() => {
              longPressFired.current = true;
              submit();
            }}
            onPress={onTapConfirm}
            wrapLabel
            block
          />
          <Animated.View
            pointerEvents="none"
            style={[charge, { position: 'absolute', height: 5, bottom: 2, backgroundColor: t.onAccent }]}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  rule: { height: StyleSheet.hairlineWidth, opacity: 0.9 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, minHeight: 64, paddingVertical: 7 },
  diamond: { width: 9, height: 9, marginTop: 8, transform: [{ rotate: '45deg' }] },
  bar: { width: 3, alignSelf: 'stretch', borderRadius: 2 },
  text: { flex: 1, gap: 4 },
  titleLine: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  marker: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, flexShrink: 0 },
  preview: { paddingBottom: 10, paddingHorizontal: 12 },
  actions: { flexDirection: 'row', alignItems: 'center' },
  collapse: { minWidth: 88 },
  confirm: { flex: 1 },
});
