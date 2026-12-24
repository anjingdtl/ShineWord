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
import { readResponse, setResponse, setRhythm, usePerformance } from '../features/harbor/QuayResponse';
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
  const {rhythm,reduced}=usePerformance();
  const [cues, setCues] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    readResponse().then(on => { if (alive) setCues(on); }).catch(() => undefined);
    return () => { alive = false; };
  }, []);
  return (
    <Card>
      <SectionHeader title="演出节奏" subtitle={reduced?'系统已开启减少动画，当前使用极速直出。':'轻点剧本区可跳过本次演出。'}/>
      <View style={{gap:8,marginBottom:14}}>
        {(['cinema','crisp','instant'] as const).map((value,i)=><Button key={value} block wrapLabel
          testID={'rhythm-'+value} label={['电影演出','利落节奏','极速直出'][i]} selected={value===rhythm}
          variant={value===rhythm?'primary':'secondary'}
          onPress={()=>void setRhythm(value).catch(()=>setError('无法保存演出节奏。'))}/>)}
      </View>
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
          点选、蓄力、落骰与受击时提供反馈。系统静音时不触发。
        </Text>
        <Text style={[typeStyle(theme, theme.type.small), { color: theme.onRaised.secondary }]}>
          正文字号跟随系统「显示大小」。放大后可分别滚动正文和行动区。
        </Text>
        {error ? (
          <Text style={[typeStyle(theme, theme.type.small), { color: theme.semanticText.bad }]}>{error}</Text>
        ) : null}
      </View>
    </Card>
  );
}

function ScanPreference(){
  const {scanlines,toggleScanlines}=useTheme();
  return <Button variant="secondary" block wrapLabel label={scanlines?'梭 · 扫描线已开启':'梭 · 扫描线已关闭'}
    testID="scan-toggle" onPress={()=>toggleScanlines(!scanlines)}/>;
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
            <Button block wrapLabel testID="open-gallery" label="主题画廊 · 预览骰盘和决策卡" onPress={()=>nav.navigate('ThemeGallery')}/>
            <ThemeSkinCard />
            <ScanPreference/>
            <AvatarCard />
          </>
        ) : null}
        {section === 'reading' ? <ReadingSection /> : null}
        {section === 'about' ? <AboutCard /> : null}
      </ScrollView>
    </ScreenShell>
  );
}
