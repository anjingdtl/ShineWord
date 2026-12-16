/**
 * EndingView — the epilogue, read before it is operated.
 *
 * Two traceable causal lines and one review action, in that order. Everything
 * else the player might want to audit (signatures, receipts, the dice rule,
 * every committed turn) stays one tap away under 完整经历, and nothing that
 * was never reached is shown (mobile-ux §04「尾声和重玩」).
 */
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../theme';
import { typeStyle } from '../../components/typography';
import { Button } from '../../components/Button';
import { SceneArt, type SceneId } from './SceneArt';

export function EndingView(props: {
  scene: SceneId;
  place: string;
  title: string;
  description: string;
  lines: { body: string }[];
  details: { body: string }[];
  /** Verified decision to review; `null` falls back to the whole run. */
  anchor: { version: number; label: string } | null;
  onReview: (version?: number) => void;
  onFullHistory: () => void;
  onReplay?: () => void;
  replayLabel?: string;
  busy?: boolean;
}): React.JSX.Element {
  const { theme: t } = useTheme();
  const [open, setOpen] = useState(false);
  const reviewLabel = props.anchor ? `回看${props.anchor.label}的决定` : '回看这一路';
  return (
    <View style={{ gap: t.space.md }}>
      <SceneArt scene={props.scene} height={260} testID="ending-art" />
      <Text style={[typeStyle(t, t.type.note), { color: t.accentOnBase }]}>{props.place}</Text>
      <Text
        accessibilityRole="header"
        testID="ending-title"
        style={[typeStyle(t, t.type.epilogue), { color: t.text.primary }]}>
        {props.title}
      </Text>
      <Text style={[typeStyle(t, t.type.story), { color: t.text.primary }]}>{props.description}</Text>
      {props.lines.length ? (
        <View style={styles.causes}>
          {props.lines.map((line, index) => (
            <View key={`${index}-${line.body}`} style={styles.cause}>
              <View style={styles.rail}>
                <View style={[styles.dot, { backgroundColor: t.accentOnBase }]} />
                {index < props.lines.length - 1 ? (
                  <View style={[styles.link, { backgroundColor: t.border.colorStrong }]} />
                ) : null}
              </View>
              <Text style={[typeStyle(t, t.type.story), { color: t.text.primary, flex: 1 }]}>
                {line.body}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
      <Button
        label={reviewLabel}
        block
        wrapLabel
        testID="quay-cause"
        disabled={props.busy}
        onPress={() => props.onReview(props.anchor?.version)}
      />
      {props.onReplay && props.replayLabel ? (
        <Button
          label={props.replayLabel}
          block
          wrapLabel
          variant="secondary"
          testID="quay-replay"
          disabled={props.busy}
          onPress={props.onReplay}
        />
      ) : null}
      <Pressable
        onPress={() => setOpen(value => !value)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel="完整经历"
        testID="ending-details"
        style={styles.more}>
        <Text style={[typeStyle(t, t.type.note), { color: t.text.secondary }]}>
          {open ? '收起完整经历' : '完整经历'}
        </Text>
      </Pressable>
      {open ? (
        <View style={{ gap: t.space.sm }}>
          {props.details.map((item, index) => (
            <Text key={`${index}-${item.body}`} style={[typeStyle(t, t.type.cost), { color: t.text.secondary }]}>
              {item.body}
            </Text>
          ))}
          <Button
            label="看每一回合的原文"
            block
            wrapLabel
            variant="secondary"
            testID="quay-history"
            disabled={props.busy}
            onPress={props.onFullHistory}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  causes: { gap: 12, paddingVertical: 4 },
  cause: { flexDirection: 'row', gap: 12 },
  rail: { alignItems: 'center', width: 10 },
  dot: { width: 8, height: 8, borderRadius: 4, marginTop: 10 },
  link: { width: 1, flex: 1, marginTop: 4 },
  more: { alignSelf: 'flex-start', minHeight: 48, justifyContent: 'center' },
});
