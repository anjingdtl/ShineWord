/**
 * AdventureShelf — the entry to the built-in offline story.
 *
 * First visit: the story's name, its one-line dilemma, what it costs you in
 * time, and the two identities. Coming back: one card that says where you
 * stopped. Everything else (older lines, forks, save files) is one row away on
 * 所有进度, so "continue" appears exactly once on this page.
 */
import React, { useEffect, useRef, useState } from 'react';
import { useIsFocused } from '@react-navigation/native';
import {StageParticles} from '../story/StageParticles';
import {Portrait} from '../story/StoryTheater';
import {Card} from '../../components/Card';
import { Text, View, Pressable, useWindowDimensions } from 'react-native';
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
  const {height,fontScale}=useWindowDimensions();
  const focused=useIsFocused();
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
  const artHeight = Math.round(height * (latest?.local && !fresh ? 0.24 : 0.39));
  return <View style={{ gap: t.space.md }}>
    <View style={{marginHorizontal:-16}}>
      <SceneArt scene={latest&&!latest.local?'neutral':'ticket'} height={artHeight} testID="shelf-art"/>
      <StageParticles paused={!focused} height={artHeight}/>
      <View style={{position:'absolute',bottom:0,left:0,right:0,padding:14,backgroundColor:t.stage.scrimTop}}>
        <Text style={caption}>{latest&&!fresh?headline:'离线可玩 · 约 8 分钟 · 5 次决定'}</Text>
        <Text accessibilityRole="header" style={[typeStyle(t,t.type.epilogue),{color:t.text.primary}]}>
          {latest&&!fresh?latest.title:ticketTitle}
        </Text>
      </View>
    </View>
    {latest&&!fresh?<ChoiceRow testID="harbor-continue"
      leading={<Portrait name={recap?.role??latest.title} size={52}/>}
      title={latest.recover?'处理上次没做完的行动':ended?'回看 · '+recap!.end!.title:'继续这一刻'}
      cost={detail} marker={'第 '+latest.version+' 步'} mode="direct" disabled={busy}
      onPress={()=>{recordStartupEvent('quay_open',{resume:true});nav.navigate('Play',latest.coords);}}/>:null}
    {adventureFeatures.newRuns && latest && !fresh && !ended
      ? <Button label="另开一场冒险" wrapLabel style={{ minHeight: 48 }} testID="harbor-new" variant="secondary" onPress={() => setFresh(true)} />
      : adventureFeatures.newRuns && <>

        <Text style={[typeStyle(t, t.type.story), { color: t.text.primary }]}>
          {recap?.hook ?? '让药赶上天亮前的渡船，决定谁能过江、谁承担代价。'}
        </Text>
        <Text style={caption}>选一个身份，即刻入场</Text>
        <View style={{flexDirection:fontScale>=1.3?'column':'row',gap:10}}>
          {(['clerk','pilot'] as const).map((role,i)=><Pressable key={role} accessibilityRole="button"
            testID={'role-'+role} disabled={busy} onPress={()=>void start(role)}
            style={({pressed})=>[fontScale>=1.3?{}:{flex:1},pressed?{opacity:.85}:null]}>
            <Card padding={20} ornament>
              <View style={{alignItems:'center',gap:6,paddingVertical:4}}>
                <Portrait name={roles[role].name} size={70} slot={i}/>
                <Text style={[typeStyle(t,t.type.choice),{color:t.onRaised.primary,textAlign:'center'}]}>{roles[role].name}</Text>
                <Text style={[typeStyle(t,t.type.note),{color:t.accentText,textAlign:'center'}]}>{i?'◆ 顶夜班':'◆ 签名调账'}</Text>
                <Text style={[typeStyle(t,t.type.cost),{color:t.onRaised.secondary,textAlign:'center'}]}>{i?'让出票，也有机会同行。':'查底账，明早由我出庭。'}</Text>
              </View>
            </Card>
          </Pressable>)}
        </View>
      </>}
    {latest&&fresh?<Button variant="secondary" label="回到上次冒险" onPress={()=>setFresh(false)}/>:null}
    {busy && <Text accessibilityLiveRegion="polite" style={caption}>正把你带到渡口…</Text>}
    {!!error && <StatusBanner tone="error" message={error} />}
  </View>;
}
