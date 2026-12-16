/**
 * 我的 Tab — four short rows, one topic each.
 *
 * The page used to stack a skin picker, an avatar picker and the whole model
 * form on one scroll, so a player sent here to "set up a model" landed on
 * wallpapers. Each row now opens its own page (mobile-ux §03).
 */
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ChevronRight } from 'lucide-react-native';
import { Header } from '../components/Header';
import { ScreenShell } from '../components/ScreenShell';
import { typeStyle } from '../components/typography';
import { useTheme } from '../theme/ThemeContext';
import { useAppSession } from '../state/AppSessionContext';
import type { RootStackParamList, SettingsSection } from '../navigation/types';

export function ProfileScreen(): React.JSX.Element {
  const { theme } = useTheme();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { profile, profileError } = useAppSession();
  const rows: { section: SettingsSection; title: string; detail: string }[] = [
    {
      section: 'model',
      title: '模型连接',
      detail: profileError ? '保存的配置读不出来，点进来重新设置'
        : profile ? `已保存 · ${profile.name} · ${profile.model}` : '还没连接模型',
    },
    { section: 'appearance', title: '外观与头像', detail: '主题皮肤与头像' },
    { section: 'reading', title: '阅读与声音', detail: '做完决定后如何提醒你' },
    { section: 'about', title: '关于', detail: '版本与作者' },
  ];
  return (
    <ScreenShell>
      <Header
        title="我的"
        subtitle="模型 · 外观 · 阅读 · 关于"
        // Debug-only: the theme self-check gallery is reached by a long press
        // and is not registered in release builds (plan §6.5).
        onTitleLongPress={__DEV__ ? () => navigation.navigate('ThemeGallery') : undefined}
      />
      <ScrollView contentContainerStyle={{ padding: theme.space.lg, gap: theme.space.sm }}>
        {rows.map(row => (
          <Pressable
            key={row.section}
            testID={`settings-${row.section}`}
            accessibilityRole="button"
            accessibilityLabel={`${row.title}。${row.detail}`}
            onPress={() => navigation.navigate('SettingsSection', { section: row.section, origin: 'profile' })}
            style={({ pressed }) => [
              styles.row,
              {
                backgroundColor: theme.bg.raised,
                borderColor: theme.border.color,
                borderWidth: theme.border.hairline,
                borderRadius: theme.radius.md,
                paddingHorizontal: theme.space.lg,
                paddingVertical: theme.space.md,
                gap: theme.space.md,
                opacity: pressed ? 0.75 : 1,
              },
            ]}>
            <View style={{ flex: 1, gap: theme.space.xs }}>
              <Text style={[typeStyle(theme, theme.type.choice), { color: theme.onRaised.primary }]}>
                {row.title}
              </Text>
              <Text style={[typeStyle(theme, theme.type.cost), { color: theme.onRaised.secondary }]}>
                {row.detail}
              </Text>
            </View>
            <ChevronRight size={20} color={theme.onRaised.secondary} strokeWidth={1.8} />
          </Pressable>
        ))}
      </ScrollView>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 68 },
});
