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
import React from 'react';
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
  marker?: string;
  expanded?: boolean;
  disabled?: boolean;
  onPress: () => void;
  children?: React.ReactNode;
}): React.JSX.Element {
  const { theme: t } = useTheme();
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
    <View>
      <View style={[styles.rule, { backgroundColor: t.border.color }]} />
      <Pressable
        testID={props.testID}
        accessibilityRole="button"
        accessibilityLabel={spoken}
        accessibilityState={{ disabled, expanded: props.expanded === true }}
        disabled={disabled}
        onPress={props.onPress}
        style={({ pressed }) => [
          styles.row,
          { opacity: blocked ? 0.55 : pressed ? 0.72 : 1 },
        ]}>
        {props.expanded ? (
          <View style={[styles.bar, { backgroundColor: t.accent.primary }]} />
        ) : blocked ? null : (
          <View style={[styles.diamond, { backgroundColor: t.accent.secondary }]} />
        )}
        <View style={styles.text}>
          <View style={styles.titleLine}>
            <Text style={[typeStyle(t, t.type.choice), { color: t.text.primary, flexShrink: 1 }]}>
              {props.title}
            </Text>
            {props.marker ? (
              <Text
                style={[
                  typeStyle(t, t.type.note),
                  styles.marker,
                  { color: t.accentOnBase, borderColor: t.border.colorStrong },
                ]}>
                {props.marker}
              </Text>
            ) : null}
          </View>
          {!!props.cost && (
            <Text style={[typeStyle(t, t.type.cost), { color: t.text.secondary }]}>{props.cost}</Text>
          )}
        </View>
      </Pressable>
      {props.expanded ? props.children : null}
    </View>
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
  note?: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCollapse: () => void;
  busy?: boolean;
  confirmTestID?: string;
  collapseTestID?: string;
}): React.JSX.Element {
  const { theme: t } = useTheme();
  return (
    <View style={[styles.preview, { gap: t.space.sm }]}>
      {props.lines.map((line, index) => (
        <Text
          key={`${index}-${line.text}`}
          style={[
            typeStyle(t, line.tone === 'accent' ? t.type.choice : t.type.cost),
            { color: line.tone === 'accent' ? t.accentOnBase : t.text.primary },
          ]}>
          {line.text}
        </Text>
      ))}
      {props.note ? (
        <Text style={[typeStyle(t, t.type.note), { color: t.text.secondary }]}>{props.note}</Text>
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
        <Button
          label={props.confirmLabel}
          testID={props.confirmTestID ?? 'preview-confirm'}
          disabled={props.busy}
          onPress={props.onConfirm}
          wrapLabel
          style={styles.confirm}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  rule: { height: StyleSheet.hairlineWidth, opacity: 0.9 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, minHeight: 68, paddingVertical: 14 },
  diamond: { width: 9, height: 9, marginTop: 8, transform: [{ rotate: '45deg' }] },
  bar: { width: 3, alignSelf: 'stretch', borderRadius: 2 },
  text: { flex: 1, gap: 4 },
  titleLine: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  marker: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  preview: { paddingBottom: 16, paddingLeft: 15 },
  actions: { flexDirection: 'row', alignItems: 'center' },
  collapse: { minWidth: 88 },
  confirm: { flex: 1 },
});
