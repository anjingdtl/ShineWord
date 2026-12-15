import React, { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { adventureFeatures, beginHarbor, type HarborRole, type lastAdventure, roles, ticketTitle, ticketSource } from '../../../adventure';
import type { AppTabNavigation } from '../../navigation/types';
import { typeStyle } from '../../components/typography';
import { StatusBanner } from '../../components/StatusBanner';
import { Button } from '../../components/Button';
import { useTheme } from '../../theme';
import { QuayInk } from './QuayInk';
import { recordStartupEvent } from '../../../../../src/application/observability/startupTrace';
import { Ticket } from './Ticket';

export function AdventureShelf({ latest }: { latest?: Awaited<ReturnType<typeof lastAdventure>> }) {
  const nav = useNavigation<AppTabNavigation>();
  const { theme: t } = useTheme();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fresh, setFresh] = useState(false);
  const running = useRef(false);
  async function start(role: HarborRole) {
    if (running.current) return;
    running.current = true;
    recordStartupEvent('quay_open',{resume:false});
    setBusy(true); setError('');
    try {
      const target = await beginHarbor(role);
      setFresh(false);
      nav.navigate('Play',target);
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { running.current = false; setBusy(false); }
  }
  const caption = [typeStyle(t,t.type.small),{ color: t.accentOnBase }];
  useEffect(() => {
    if (latest !== undefined) recordStartupEvent('quay_shelf',{hasSave:!!latest});
  },[latest]);
  if (latest === undefined) return <Text style={caption}>正在找回上次的冒险…</Text>;
  const recap = latest?.story;
  const tag = recap?.remaining != null ? `还可办 ${recap.remaining} 件` : recap?.stage;
  const reminder = recap?.end ? recap.end.description : recap?.objective;
  return <View style={{ gap: t.space.md }}>
    {latest && <>
      <Text style={caption}>{latest.recover ? '上次有一件未处理的事' : recap?.end ? '故事已落幕' : '上次停在这里'}</Text>
      <Ticket testID="harbor-continue" disabled={busy}
        title={latest.recover ? '恢复未完成的行动' : recap?.end ? `重看 · ${recap.end.title}` : `继续 · ${latest.title}`}
        marker="›" detail={recap ? [recap.role,tag,...(recap.promise && !recap.end ? [recap.promise] : []),reminder].join(' · ') : `已保存至第 ${latest.version} 步`}
        onPress={() => {recordStartupEvent('quay_open',{resume:true}); nav.navigate('Play',latest.coords);}} />
    </>}
    {adventureFeatures.newRuns && latest && !fresh && !recap?.end
      ? <Button label="另开一场冒险" wrapLabel style={{minHeight:48}} testID="harbor-new" variant="secondary" onPress={() => setFresh(true)} />
      : adventureFeatures.newRuns && <>
        {!latest && <QuayInk/>}
        <Text style={caption}>离线可玩  /  约 8 分钟  /  5 次决定</Text>
        <Text accessibilityRole="header" style={[typeStyle(t,t.type.title),{ color: t.text.primary }]}>{ticketTitle}</Text>
        <Text style={[typeStyle(t,t.type.body),{ color: t.text.primary }]}>{ticketSource}</Text>
        <Text style={caption}>选一个身份，即刻入场</Text>
        {(['clerk','pilot'] as const).map(role => <Ticket key={role} title={roles[role].name} identity={role}
          testID={`role-${role}`} detail={role === 'clerk' ? '“我能用自己的名字调底账。明天有人要追责，先来找我。”' : '“把票让给别人，我还能以值夜人的身份登船。”'}
          marker="›" disabled={busy} onPress={() => { void start(role); }} />)}
      </>}
    {busy && <Text accessibilityLiveRegion="polite" style={caption}>正把你带到渡口…</Text>}
    {!!error && <StatusBanner tone="error" message={error} />}
  </View>;
}
