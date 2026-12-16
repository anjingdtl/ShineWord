/**
 * AdventureShelf — the entry to the built-in offline story.
 *
 * First visit: the story's name, its one-line dilemma, what it costs you in
 * time, and the two identities. Coming back: one card that says where you
 * stopped. Everything else (older lines, forks, save files) is one row away on
 * 所有进度, so "continue" appears exactly once on this page.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { adventureFeatures, beginHarbor, type HarborRole, type lastAdventure, roles, ticketTitle } from '../../../adventure';
import type { AppTabNavigation } from '../../navigation/types';
import { typeStyle } from '../../components/typography';
import { StatusBanner } from '../../components/StatusBanner';
import { Button } from '../../components/Button';
import { useTheme } from '../../theme';
import { SceneArt } from '../story/SceneArt';
import { ChoiceRow } from '../story/ChoiceList';
import { recordStartupEvent } from '../../../../../src/application/observability/startupTrace';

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
    recordStartupEvent('quay_open', { resume: false });
    setBusy(true); setError('');
    try {
      const target = await beginHarbor(role);
      setFresh(false);
      nav.navigate('Play', target);
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { running.current = false; setBusy(false); }
  }
  const caption = [typeStyle(t, t.type.note), { color: t.accentOnBase }];
  const note = [typeStyle(t, t.type.cost), { color: t.text.secondary }];
  useEffect(() => {
    if (latest !== undefined) recordStartupEvent('quay_shelf', { hasSave: !!latest });
  }, [latest]);
  if (latest === undefined) return <Text style={caption}>正在找回上次的冒险…</Text>;
  const recap = latest?.story;
  const ended = !!recap?.end;
  const headline = latest?.recover ? '上次有一件没处理完的事'
    : ended ? '故事已落幕' : '上次停在这里';
  const detail = recap
    ? [
        recap.role,
        recap.stage,
        ...(recap.promise && !ended ? [recap.promise] : []),
        ended ? recap.end!.title : recap.objective,
      ].join(' · ')
    : `已保存至第 ${latest?.version ?? 0} 步`;
  return <View style={{ gap: t.space.md }}>
    {latest && <>
      <Text style={caption}>{headline}</Text>
      {latest.previous?.text ? <Text style={note}>{latest.previous.text}</Text> : null}
      <ChoiceRow
        testID="harbor-continue"
        title={latest.recover ? '处理上次没做完的行动' : ended ? `回看 · ${recap!.end!.title}` : `继续 · ${latest.title}`}
        cost={detail}
        mode="direct"
        disabled={busy}
        onPress={() => { recordStartupEvent('quay_open', { resume: true }); nav.navigate('Play', latest.coords); }}
      />
    </>}
    {adventureFeatures.newRuns && latest && !fresh && !ended
      ? <Button label="另开一场冒险" wrapLabel style={{ minHeight: 48 }} testID="harbor-new" variant="secondary" onPress={() => setFresh(true)} />
      : adventureFeatures.newRuns && <>
        {!latest && <SceneArt scene="ticket" height={170} testID="shelf-art" />}
        <Text style={caption}>离线可玩 · 约 8 分钟 · 5 次决定</Text>
        <Text accessibilityRole="header" style={[typeStyle(t, t.type.epilogue), { color: t.text.primary }]}>
          {ticketTitle}
        </Text>
        <Text style={[typeStyle(t, t.type.story), { color: t.text.primary }]}>
          {recap?.hook ?? '让药赶上天亮前的渡船，决定谁能过江、谁承担代价。'}
        </Text>
        <Text style={caption}>选一个身份，即刻入场</Text>
        {(['clerk', 'pilot'] as const).map(role => (
          <ChoiceRow
            key={role}
            title={roles[role].name}
            cost={role === 'clerk'
              ? '我能签名调出底账。明早追责，得由我出庭。'
              : '我能顶夜班上船。把票让出去，也有机会同行。'}
            mode="direct"
            testID={`role-${role}`}
            disabled={busy}
            onPress={() => { void start(role); }}
          />
        ))}
      </>}
    {busy && <Text accessibilityLiveRegion="polite" style={caption}>正把你带到渡口…</Text>}
    {!!error && <StatusBanner tone="error" message={error} />}
  </View>;
}
