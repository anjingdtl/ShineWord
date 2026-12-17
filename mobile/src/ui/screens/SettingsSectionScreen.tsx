/**
 * SettingsSectionScreen — one settings topic per page.
 *
 * 我的 is a short list; each row opens exactly one of these. Model connection
 * is a page of its own so that reaching it from the library never lands the
 * player on a skin picker with no explanation (mobile-ux §05「导入与模型连接」).
 */
import React, { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Header } from '../components/Header';
import { ScreenShell } from '../components/ScreenShell';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { SectionHeader } from '../components/SectionHeader';
import { StatusBanner } from '../components/StatusBanner';
import { typeStyle } from '../components/typography';
import { AboutCard } from '../features/profile/AboutCard';
import { ProfileFormCard } from '../features/profile/ProfileFormCard';
import { ThemeSkinCard } from '../features/profile/ThemeSkinCard';
import { AvatarCard } from '../features/avatar';
import { useProfileForm } from '../features/profile/useProfileForm';
import { readResponse, setResponse } from '../features/harbor/QuayResponse';
import { useTheme } from '../theme/ThemeContext';
import { useAppSession } from '../state/AppSessionContext';
import type { RootStackParamList } from '../navigation/types';

export type SettingsSection = 'model' | 'appearance' | 'reading' | 'about';

const TITLES: Record<SettingsSection, string> = {
  model: '模型连接',
  appearance: '外观与头像',
  reading: '阅读与声音',
  about: '关于',
};

function ReadingSection(): React.JSX.Element {
  const { theme } = useTheme();
  const [cues, setCues] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    readResponse().then(on => { if (alive) setCues(on); }).catch(() => undefined);
    return () => { alive = false; };
  }, []);
  return (
    <Card>
      <SectionHeader title="阅读与声音" subtitle="决定做完后如何提醒你" />
      <View style={{ gap: theme.space.md }}>
        <Button
          block
          wrapLabel
          variant="secondary"
          selected={cues}
          testID="settings-cues"
          label={cues ? '轻振与铃声：开' : '轻振与铃声：关'}
          onPress={() => {
            void setResponse(!cues).then(() => setCues(!cues)).catch(() => setError('没能保存声音偏好。'));
          }}
        />
        <Text style={[typeStyle(theme, theme.type.small), { color: theme.onRaised.secondary }]}>
          只在结果已经可以阅读之后提醒一次。回看、旋屏和刷新不会重复提醒。
        </Text>
        <Text style={[typeStyle(theme, theme.type.small), { color: theme.onRaised.secondary }]}>
          正文字号跟随系统「显示大小」。放大后故事页会改为单列滚动，图景收窄，行动和代价都不会被裁掉。
        </Text>
        {error ? (
          <Text style={[typeStyle(theme, theme.type.small), { color: theme.semanticText.bad }]}>{error}</Text>
        ) : null}
      </View>
    </Card>
  );
}

export function SettingsSectionScreen(): React.JSX.Element {
  const { theme } = useTheme();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { section } = useRoute<RouteProp<RootStackParamList, 'SettingsSection'>>().params;
  const { profileError } = useAppSession();
  const form = useProfileForm();
  return (
    <ScreenShell bottom>
      <Header title={TITLES[section]} onBack={() => nav.goBack()} backLabel="‹ 返回" />
      <ScrollView contentContainerStyle={{ padding: theme.space.lg, gap: theme.space.md }}>
        {section === 'model' ? (
          <>
            {profileError ? (
              <StatusBanner
                tone="warning"
                title="保存的模型配置读不出来"
                // The stored error already says what is wrong and what a replacement needs;
                // nothing here may promise that simply saving again is enough.
                message={`${profileError.replace(/。$/, '')}。离线故事不受影响。`}
              />
            ) : null}
            <ProfileFormCard form={form} submitLabel="保存并返回" onSaved={() => nav.goBack()} />
          </>
        ) : null}
        {section === 'appearance' ? (
          <>
            <ThemeSkinCard />
            <AvatarCard />
          </>
        ) : null}
        {section === 'reading' ? <ReadingSection /> : null}
        {section === 'about' ? <AboutCard /> : null}
      </ScrollView>
    </ScreenShell>
  );
}
