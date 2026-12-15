/**
 * 我的 Tab — model endpoint, keychain secret, theme skin, about (plan §9).
 *
 * P3.4: every control is a phase-3 component (the local `legacyInput` frame is
 * gone), the sections are layered (皮肤 / 模型与密钥 / 关于) and the product
 * brand is Shine-TRPG. Profile persistence keeps its v1 key with an in-place
 * schema normalization; the API key still uses the Keychain-only path.
 *
 * Offline play always starts in the adventure tab.
 */
import React from 'react';
import { KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Header } from '../components/Header';
import { ScreenShell } from '../components/ScreenShell';
import { AboutCard } from '../features/profile/AboutCard';
import { ProfileFormCard } from '../features/profile/ProfileFormCard';
import { ThemeSkinCard } from '../features/profile/ThemeSkinCard';
import { AvatarCard } from '../features/avatar';
import { useProfileForm } from '../features/profile/useProfileForm';
import { useTheme } from '../theme/ThemeContext';
import type { RootStackParamList } from '../navigation/types';

export function ProfileScreen(): React.JSX.Element {
  const { theme } = useTheme();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const form = useProfileForm();
  return (
    <ScreenShell>
      <Header
        title="我的"
        subtitle="模型端点 · 密钥 · 头像 · 主题皮肤 · 关于"
        // Debug-only: the theme self-check gallery is reached by a long press
        // and is not registered in release builds (plan §6.5).
        onTitleLongPress={__DEV__ ? () => navigation.navigate('ThemeGallery') : undefined}
      />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={theme.space.sm} style={{ flex: 1 }}><ScrollView contentContainerStyle={{ padding: theme.space.lg, gap: theme.space.md }}>
        <ThemeSkinCard />
        <AvatarCard />
        <ProfileFormCard form={form} submitLabel="保存" onSaved={() => undefined} />
        <AboutCard />
      </ScrollView></KeyboardAvoidingView>
    </ScreenShell>
  );
}
