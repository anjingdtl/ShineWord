/**
 * TurnCard — one committed turn as 选择 → 结果 → 故事.
 *
 * The card never invents content: the roll strip only appears when the turn
 * actually has a persisted roll, and the narrative text is whatever the
 * narrator stored. Choice and result come from the frozen player contract
 * and historical snapshots; internal setup rows are absent from the feed.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Card } from '../../components/Card';
import { typeStyle } from '../../components/typography';
import { useTheme } from '../../theme/ThemeContext';
import {DiceResult} from '../story/DiceResult';
import Animated,{FadeIn} from 'react-native-reanimated';
import {usePerformance} from '../harbor/QuayResponse';
import type { TurnView } from '../../../runtime';

export function splitProseSentences(text: string): string[] {
  const parts = text.match(/[^。！？\n]+[。！？\n]?|[。！？\n]/gu);
  return parts && parts.length ? parts.map((s) => s.trimEnd()).filter(Boolean) : [text];
}

export function TurnCard(props: { turn: TurnView; fresh?: boolean; skip?: boolean }): React.JSX.Element {
  const { theme } = useTheme();
  const {scale}=usePerformance();
  const { turn } = props;
  const animateReveal = Boolean(props.fresh && !props.skip && scale > 0);
  const paragraphs = turn.text.split(/\n+/).filter(Boolean);
  return (
    <View style={[styles.wrapper, theme.id === 'manga' ? styles.mangaWrapper : null]}>
      <Card ornament={theme.ornament.corner !== 'hud'} padding={theme.id === 'manga' ? theme.space.xl : undefined}>
        <View style={{ gap: theme.space.md }}>
          {turn.choice ? (
            <View style={{ gap: theme.space.xs }}>
              <Text style={[typeStyle(theme, theme.type.micro), { color: theme.onRaised.secondary }]}>
                你的选择
              </Text>
              <Text style={[typeStyle(theme, theme.type.small), { color: theme.onRaised.primary }]}>
                {turn.choice}
              </Text>
            </View>
          ) : null}
          {turn.roll?<DiceResult dice={turn.roll}/>:null}
          {turn.result ? (
            <View style={{ gap: theme.space.xs }}>
              <Text style={[typeStyle(theme, theme.type.micro), { color: theme.onRaised.secondary }]}>
                行动结果
              </Text>
              <Text style={[typeStyle(theme, theme.type.small), { color: theme.onRaised.primary }]}>
                {turn.result}
              </Text>
              {turn.resultDetails ? (
                <Text style={[typeStyle(theme, theme.type.caption), { color: theme.onRaised.secondary }]}>
                  {turn.resultDetails}
                </Text>
              ) : null}

            </View>
          ) : null}
          {turn.text ? (
            <View style={{ gap: theme.space.sm,
              ...(turn.choice || turn.result ? { paddingTop: theme.space.sm,
                borderTopWidth: theme.border.hairline, borderTopColor: theme.border.color } : {}) }}>
              <Text style={[typeStyle(theme, theme.type.micro), { color: theme.onRaised.secondary }]}>
                故事
              </Text>
              {animateReveal
                ? splitProseSentences(turn.text).map((line, index) => (
                    <Animated.Text
                      key={index}
                      entering={FadeIn.delay(Math.min(10, index) * 70 * scale).duration(220 * scale)}
                      style={[typeStyle(theme, theme.type.story), { color: theme.onRaised.primary }]}
                    >
                      {line}
                    </Animated.Text>
                  ))
                : paragraphs.map((line, index) => (
                    <Text
                      key={index}
                      style={[typeStyle(theme, theme.type.story), { color: theme.onRaised.primary }]}
                    >
                      {line}
                    </Text>
                  ))}
            </View>
          ) : null}
          {turn.resumed ? (
            <Text style={[typeStyle(theme, theme.type.caption), { color: theme.semanticText.info }]}>
              ⟲ 接续了上次的行动
            </Text>
          ) : null}
        </View>
      </Card>

      {/* Skin-specific narrative framing (plan §26). */}
      {theme.id === 'ink' ? (
        <View
          pointerEvents="none"
          style={[
            styles.inkRule,
            { backgroundColor: theme.accent.secondary, borderRadius: theme.radius.sm },
          ]}
        />
      ) : null}
      {theme.id === 'manga' ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: theme.space.xl,
            bottom: -5,
            width: theme.space.lg,
            height: theme.space.lg,
            backgroundColor: theme.bg.raised,
            borderRightWidth: theme.effects.cardBorderWidth,
            borderBottomWidth: theme.effects.cardBorderWidth,
            borderColor: theme.border.color,
            transform: [{ rotate: '45deg' }],
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { position: 'relative' },
  mangaWrapper: { marginBottom: 12 },
  inkRule: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 2 },
});
