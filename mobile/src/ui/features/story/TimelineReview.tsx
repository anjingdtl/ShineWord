import React from 'react';
import { Text, View } from 'react-native';
import { GitBranch } from 'lucide-react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Button } from '../../components/Button';
import { typeStyle } from '../../components/typography';
import { useTheme } from '../../theme';
import { usePerformance } from '../harbor/QuayResponse';
import type { Scenes } from './types';

export function TimelineReview({
  rows,
  focus,
  onFork,
  branches = [],
}: {
  rows: Scenes;
  focus?: number;
  onFork?: (version: number) => void;
  branches?: number[];
}) {
  const { theme: t } = useTheme();
  const { scale } = usePerformance();
  return (
    <View>
      {rows.map((entry) => {
        const hot = entry.version === focus;
        const forks = branches.filter((v) => v === entry.version - 1).length;
        return (
          <Animated.View
            key={entry.version}
            entering={hot && scale ? FadeIn.duration(400 * scale) : undefined}
            style={{
              borderLeftWidth: 2,
              borderColor: hot ? t.accent.primary : t.accentOnBase,
              marginLeft: 9,
              padding: 14,
              gap: 8,
            }}
          >
            <View
              style={{
                position: 'absolute',
                left: -7,
                top: 20,
                width: 12,
                height: 12,
                borderRadius: 6,
                backgroundColor: t.accentOnBase,
              }}
            />
            <Text accessibilityRole="header" style={[typeStyle(t, t.type.choice), { color: t.accentOnBase }]}>
              {entry.label ?? '第 ' + entry.version + ' 次决定'}
            </Text>
            {entry.dice ? <Text style={[typeStyle(t, t.type.note), { color: t.accentOnBase }]}>◆ {entry.dice.highest} 点</Text> : null}
            {forks ? (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <GitBranch color={t.accentOnBase} size={20} />
                <Text style={{ color: t.text.primary }}>此前另开 {forks} 条路线</Text>
              </View>
            ) : null}
            <Text style={[typeStyle(t, t.type.story), { color: t.text.primary }]} selectable>
              {entry.text}
            </Text>
            {entry.changes.length ? (
              <Text style={[typeStyle(t, t.type.note), { color: t.text.secondary }]}>
                {entry.changes.join(' · ')}
              </Text>
            ) : null}
            {onFork ? (
              <Button
                wrapLabel
                variant="secondary"
                testID={'fork-at-' + entry.version}
                label="从这次选择前另开一条路"
                onPress={() => onFork(entry.version - 1)}
              />
            ) : null}
          </Animated.View>
        );
      })}
    </View>
  );
}
