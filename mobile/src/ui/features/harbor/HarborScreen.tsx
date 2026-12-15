import React, { useEffect, useRef, useState } from 'react';
import { BackHandler, Keyboard, ScrollView, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { CommittedScene, MovePreview } from '../../../../../src/application/campaign/decisionProjection';
import { recordStartupEvent } from '../../../../../src/application/observability/startupTrace';
import { adventureFeatures, beginHarbor, readAdventure, roles, type Coordinates } from '../../../adventure';
import { createLocalSession, exportCampaignSave, holdAuthoredOutbox, requestAuthoredOutbox } from '../../../runtime';
import { createExportFile, writeExportFile } from '../../../fileBridge';
import type { RootStackParamList } from '../../navigation/types';
import { Button } from '../../components/Button';
import { ScreenShell } from '../../components/ScreenShell';
import { typeStyle } from '../../components/typography';
import { StatusBanner } from '../../components/StatusBanner';
import { useTheme } from '../../theme';
import { Ticket } from './Ticket';
import { AdventureDesk, DiceLine, HistoryDesk, type Focus, type Page, type Step } from './AdventureDesk';
import { CostSheet, type Chosen } from './CostSheet';
import { readResponse, reportPage, setResponse } from './QuayResponse';
import { useReadingAnchor } from './useReadingAnchor';

type Panel = Focus | {mode:'log';scenes:CommittedScene[];focus?:number};
const panelTitle={write:'我有别的办法',objects:'看看渡口',bag:'人物与凭据',log:'走过的路'};

export function HarborScreen({ at }: { at: Coordinates }) {
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { theme: t } = useTheme();
  const ref = useRef<ScrollView>(null);
  const { title: heading, read, stop } = useReadingAnchor();
  const modalVisible = useRef(false);
  const writing = useRef(false);
  const started = useRef<number | undefined>(undefined);
  const announced = useRef(-1);
  const [page,setPage] = useState<Page>();
  const [chosen,select] = useState<Chosen>();
  const [panel,open] = useState<Panel>();
  const [draft,setDraft] = useState('');
  const [all,showAll] = useState(false);
  const [cues,setCues] = useState(false);
  const [busy,setBusy] = useState('');
  const [error,setError] = useState('');
  const [feedback,setFeedback] = useState('');
  const story = page?.story;
  const previous = page?.previous;
  const dice = previous?.dice;
  const home = () => nav.popTo('Tabs',{ screen: 'Campaigns' });

  useEffect(() => {
    let live = true;
    readResponse().then(on=>{if(live)setCues(on);}).catch(()=>{});
    readAdventure(at).then(next => {
      if (!live) return;
      setPage(next);
      if (next.version > 0 && !next.recoveryOnly) requestAuthoredOutbox();
    }).catch(e => { if (live) setError(e instanceof Error ? e.message : '未能读档。'); });
    return () => { live = false; };
  },[at]);

  function focusTop() {
    ref.current?.scrollTo({y:0,animated:false});
    read(modalVisible.current);
    modalVisible.current=false;
  }
  useEffect(()=>{
    if(chosen) {modalVisible.current=true;stop();return;}
    if(!page || busy) return;
    const frame=requestAnimationFrame(()=>{
      if(modalVisible.current || panel || announced.current!==page.version) focusTop();
      if(!panel && announced.current!==page.version){
        announced.current=page.version;
        reportPage(page,started.current,cues);
        started.current=undefined;
      }
    });
    return ()=>cancelAnimationFrame(frame);
  },[page,panel,busy,chosen,cues]);

  function leavePanel(){
    Keyboard.dismiss();
    open(undefined);
    requestAnimationFrame(focusTop);
  }
  function cancel(){
    if(writing.current)return;
    select(undefined);
  }
  useEffect(() => {
    if (!panel && !busy && !chosen) return;
    const listener = BackHandler.addEventListener('hardwareBackPress',() => {
      if (!writing.current) {
        if(chosen)cancel(); else leavePanel();
      }
      return true;
    });
    return () => listener.remove();
  },[panel,busy,chosen]);

  async function guarded(label: string, operation: () => Promise<void>) {
    if (writing.current) return;
    writing.current = true;
    const releaseForeground = holdAuthoredOutbox();
    setBusy(label); setFeedback(''); setError('');
    try {
      await operation();
    } catch (e) {
      if(started.current!=null) recordStartupEvent('quay_error',{elapsedMs:Math.round(Date.now()-started.current)});
      started.current=undefined;
      select(undefined); open(undefined);
      const next = await readAdventure(at).catch(() => undefined);
      setPage(next);
      setError(e instanceof Error ? e.message : '暂时无法继续。进度仍在，请重新读档。');
      requestAnimationFrame(focusTop);
    } finally {
      writing.current = false; setBusy('');
      releaseForeground();
    }
  }
  async function submit(move?: MovePreview, since=Date.now()) {
    started.current=since;
    recordStartupEvent('quay_commit',{step:page?.version ?? null,recovery:!!page?.resume});
    const session = await createLocalSession();
    if (page?.resume) {
      await session.playTurn({ ...at, intent: page.resume.intent, turnIdOverride: page.resume.turnId });
    } else if (move?.adjudication === 'fixed') {
      await session.playTurn({ ...at, intent: move.step.firstStepIntent, guidanceChoice: move.choice });
    } else throw new Error('这一步还不能做，请换一个办法。');
    const next=await readAdventure(at);
    select(undefined); open(undefined); showAll(false); setDraft('');
    setPage(next);
  }
  function choose(step:Step,context?:string) {
    if (!page) return;
    const since=Date.now();
    void guarded('正在核对这一步…', async () => {
      const session = await createLocalSession();
      const move = await session.previewMove({ ...at, candidateRef: step.candidateRef, stateVersion: page.version });
      if (context || move.confirm || move.adjudication!=='fixed') select({move,context});
      else await submit(move,since);
    });
  }
  function fork(version:number) {
    if (!page || page.recoveryOnly || version<0 || version>=page.version) return;
    void guarded('保留这份故事，另开一条路…',async () => {
      const session = await createLocalSession();
      await session.resumePostProcessing(at.branchId);
      const { branchId } = await session.rewind({ campaignId: at.campaignId, sourceBranchId: at.branchId,
        atStateVersion: version, newBranchId: `quay-alt-${Date.now().toString(36)}` });
      recordStartupEvent('quay_open',{resume:true});
      nav.replace('Play',{ campaignId: at.campaignId, branchId });
    });
  }
  function history(focus?:number) {
    void guarded('翻开记录…',async()=>{
      const session=await createLocalSession();
      const scenes=await session.adventureHistory(at.campaignId,at.branchId);
      open({mode:'log',scenes,focus});
    });
  }
  function save() {
    void guarded('整理存档…',async () => {
      const session = await createLocalSession();
      await session.resumePostProcessing(at.branchId);
      const { json } = await exportCampaignSave(at.campaignId,at.branchId);
      const uri = await createExportFile(`wujin-${at.branchId}.shineword-save.json`);
      if (uri && !await writeExportFile(uri,json)) throw new Error('写入未完成。请检查可用空间后重试。');
      setFeedback(uri ? '已导出这一局。' : '没有导出，进度仍保留在此机。');
    });
  }
  const caption = [typeStyle(t,t.type.small),{ color: t.accentOnBase }];
  const title = [typeStyle(t,t.type.title),{ color: t.text.primary }];
  const prose = [typeStyle(t,t.type.body),{ color: t.text.primary }];
  const control = { disabled: !!busy, wrapLabel: true, style: { minHeight: 48 } };
  const row = {flexDirection:'row' as const, flexWrap:'wrap' as const, gap:t.space.sm};
  const primary = page?.featuredRefs?.flatMap(key=>page.steps.filter(step=>step.candidateRef===key)) ?? [];
  const others = page?.steps.filter(step=>!primary.includes(step)) ?? [];
  const alternate = story?.identity?.role==='clerk' ? 'pilot' : 'clerk';
  const turn = page && story ? `${Math.min(page.version+1,story.total)} / ${story.total}` : '';
  const cause = story?.epilogue?.find(row=>row.decision!=null)?.decision;
  function action(step:Step){
    return <Ticket key={step.candidateRef} testID={`move-${step.methodId}`} title={step.title}
      detail={step.availability === 'available' ? step.tradeoffs : step.blockers?.join('；') || '还需准备'}
      disabled={!!busy || step.availability !== 'available'} onPress={() => choose(step)} />;
  }

  return <ScreenShell bottom>
    <ScrollView ref={ref} keyboardShouldPersistTaps="handled" onTouchStart={stop}
      contentContainerStyle={{padding:t.space.lg,gap:t.space.md}}
      importantForAccessibility={chosen?'no-hide-descendants':'auto'}>
      {error ? <StatusBanner tone="error" message={error} /> : null}
      {!!busy && !chosen && <Text accessibilityLiveRegion="polite" style={caption}>{busy}</Text>}
      {!!feedback && <Text accessibilityLiveRegion="polite" style={caption}>{feedback}</Text>}
      {!page && !error && <Text style={caption}>正在靠岸…</Text>}
      {page && story && <>
        <Text style={caption}>{story.role}  ·  {story.end?'落幕':story.stage}    {turn}  ·  离线</Text>
        <Text accessible ref={heading} accessibilityRole="header" testID="quay-question" style={title}>
          {panel ? panelTitle[panel.mode] : page.recoveryOnly ? '上次的行动还没结束' : story.end?.title ?? story.objective}
        </Text>
        {panel ? <>
          <Button {...control} variant="secondary" testID="quay-back" label={story.end?'回到结尾':'回到这次决定'} onPress={leavePanel}/>
          {panel.mode==='log'
            ? <HistoryDesk scenes={panel.scenes} focus={panel.focus} onFork={fork} canFork={!page.recoveryOnly&&!busy}/>
            : <AdventureDesk page={page} focus={panel} draft={draft} setDraft={setDraft} review={choose} busy={!!busy}/>}
        </> : <>
          {previous && <>
            <Text style={prose} testID="quay-result">{previous.text}</Text>
            {dice && <DiceLine dice={dice}/>}
            {!!previous.changes.length && !story.end && !story.promise &&
              <Text style={caption}>{previous.changes.join(' · ')}</Text>}
            {story.promise && !story.end && <Text style={caption}>
              {[story.promise,...(page.version>1 ? previous.changes : [])].join(' · ')}
            </Text>}
          </>}
          {story.end ? <>
            {story.end.description !== previous?.text && <Text style={prose}>{story.end.description}</Text>}
            {!!story.promise && <Text style={caption}>{story.promise}</Text>}
            {story.epilogue?.map(item=><Text key={item.body} style={prose}>{item.body}</Text>)}
            {!!cause && <Button {...control} block testID="quay-cause"
              label={`重看第 ${cause} 次决定`} onPress={()=>history(cause)}/>}
            {adventureFeatures.newRuns && story.identity && <Button {...control} block variant="secondary"
              testID="quay-replay" label={`换成${roles[alternate].name}再来`} onPress={()=>{
                recordStartupEvent('quay_open',{resume:false});
                void guarded('另起一场冒险…',async()=>nav.replace('Play',await beginHarbor(alternate)));
              }}/>}
          </> : page.recoveryOnly ? <>
            <Text style={prose}>{page.resume?.highest ? `已掷出 ${page.resume.highest} 点，不会重掷。` : '将接着原来的行动完成。'}</Text>
            {page.resume ? <Button {...control} label="继续未完成的行动" testID="harbor-resume"
              onPress={()=>{void guarded('正在接续…',()=>submit());}}/>
              : <StatusBanner tone="info" message="有一项待核对的操作。旧进度已保留，请先回到冒险。"/>}
          </> : <>
            {story.remaining!=null && <Text style={caption} testID="quay-remaining">封簿前还可办 {story.remaining} 件</Text>}
            <Text style={prose}>{story.opening}</Text>
            {story.remaining!==1 && <Text style={caption}>{story.pressure}</Text>}
            {primary.map(action)}
            {!!others.length && <Button {...control} block testID="quay-more" variant="secondary"
              label={all?'收起其他办法':`另外 ${others.length} 个办法`} selected={all} onPress={()=>showAll(!all)}/>}
            {all && others.map(action)}
            {!page.steps.length && <StatusBanner tone="error" message="暂时找不到能执行的办法。请回看记录或返回冒险，不会消耗机会。"/>}
            {!!page.steps.length && adventureFeatures.expression && story.identity && <>
              <Button {...control} block variant="secondary" testID="quay-phrase"
                label={draft?'改改我的想法…':'我有别的办法…'} onPress={()=>open({mode:'write'})}/>
              <View style={row}>
                <Button {...control} variant="secondary" testID="quay-objects" label="看看渡口" onPress={()=>open({mode:'objects'})}/>
                <Button {...control} variant="secondary" testID="quay-bag" label={`人物与凭据 ${story.clues.length}`}
                  onPress={()=>open({mode:'bag'})}/>
              </View>
            </>}
          </>}
          {page.version>0 && <View style={row}>
            <Button {...control} variant="secondary" testID="quay-history" label="回看记录" onPress={()=>history()}/>
            {!page.recoveryOnly && <Button {...control} variant="secondary" testID="harbor-fork"
              label="换个决定，保留原局" onPress={()=>fork(page.version-1)}/>}
          </View>}
          <View style={row}>
            {!page.recoveryOnly && <Button {...control} variant="secondary" testID="harbor-export" label="导出存档" onPress={save}/>}
            <Button {...control} variant="secondary" testID="quay-cues" label={cues?'轻振与铃声：开':'轻振与铃声：关'}
              selected={cues} onPress={()=>{void setResponse(!cues).then(()=>setCues(!cues)).catch(()=>setError('没能保存声音偏好。'));}}/>
          </View>
        </>}
      </>}
      {!panel && <Button {...control} variant="secondary" label="回到冒险" testID="harbor-home" onPress={home}/>}
    </ScrollView>
    {chosen && <CostSheet chosen={chosen} busy={!!busy} cancel={cancel} confirm={()=>{
      void guarded('写下你的决定…',()=>submit(chosen.move));
    }}/>}
  </ScreenShell>;
}
