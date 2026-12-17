/**
 * 冒险 Tab — what can I play, and where did I stop?
 *
 * The page answers those two questions and nothing else. The full campaign
 * list, older lines and save-file import moved to 所有进度 so that "continue"
 * appears exactly once and never competes with a 160dp import panel.
 */
import React, { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Header } from '../components/Header';
import { ScreenShell } from '../components/ScreenShell';
import { StatusBanner } from '../components/StatusBanner';
import { Button } from '../components/Button';
import { AdventureShelf } from '../features/harbor/AdventureShelf';
import { lastAdventure } from '../../adventure';
import { useTheme } from '../theme/ThemeContext';
import type { AppTabNavigation } from '../navigation/types';

export function CampaignsScreen(): React.JSX.Element {
  const { theme } = useTheme();
  const navigation = useNavigation<AppTabNavigation>();
  const [latest, setLatest] = useState<Awaited<ReturnType<typeof lastAdventure>>>();
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setLatest(await lastAdventure());
      setError(null);
    } catch (e) {
      setLatest(null);
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  // A fork created inside the play screen must show up as the resume target the
  // moment the tab is entered again.
  useFocusEffect(useCallback(() => { void refresh(); }, [refresh]));

  return (
    <ScreenShell>
      <Header title="冒险" subtitle="SHINE · 互动故事" />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={{ padding: theme.space.lg, gap: theme.space.md }}>
        {error ? <StatusBanner tone="error" title="操作未完成" message={error} /> : null}
        <AdventureShelf latest={latest} />
        <View style={{ marginTop: theme.space.sm }}>
          <Button
            label="所有进度与存档文件"
            variant="secondary"
            block
            wrapLabel
            style={{ minHeight: 48 }}
            testID="campaigns-all-progress"
            onPress={() => navigation.navigate('AllProgress')}
          />
        </View>
      </ScrollView>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
});
