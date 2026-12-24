import AsyncStorage from '@react-native-async-storage/async-storage';
import {DynamicStage} from '../features/story/DynamicStage';
import {Echo,StoryTheater} from '../features/story/StoryTheater';
import {ThumbActionDock} from '../features/story/ThumbActionDock';
import {DiceResult} from '../features/story/DiceResult';
import {usePerformance} from '../features/harbor/QuayResponse';
import {EncounterHud} from '../features/play/encounter/EncounterHud';
import {CombatActions} from '../features/play/encounter/CombatActions';
import {BackHandler} from 'react-native';
/**
 * PlayScreen — the online story surface.
 *
 * Same reading order and same page shape as the offline story: header with
 * 手记 / 更多, the story in the middle, and exactly one action area. The
 * guidance card, the contextual chips and the composer used to be three
 * separate regions that could each submit; they are one list now, and while a
 * conflict is running that list switches to the conflict's own legal moves.
 */
import React, { useEffect, useState } from 'react';
import { Keyboard, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ScreenShell } from '../components/ScreenShell';
import { StatusBanner } from '../components/StatusBanner';
import { Button } from '../components/Button';
import { SectionHeader } from '../components/SectionHeader';
import { Card } from '../components/Card';
import { TextField } from '../components/TextField';
import { typeStyle } from '../components/typography';
import { CampaignProgressCard, useCampaignProgress } from '../features/play/CampaignProgressCard';
import { NarrativeFeed } from '../features/play/NarrativeFeed';
import { formatWorldClock, PlayHeader } from '../features/play/PlayHeader';
import { PlayActionArea } from '../features/play/PlayActionArea';
import { GameInfoPanel } from '../features/play/panels/GameInfoPanel';
import { PlayPanel } from '../features/play/panels/PlayPanel';
import { StoryHeader } from '../features/story/StoryHeader';
import { useContextualActions } from '../features/play/hooks/useContextualActions';
import { usePlayController } from '../features/play/hooks/usePlayController';
import { recordStartupEvent } from '../../../../src/application/observability/startupTrace';
import { ThemeScope, useTheme } from '../theme/ThemeContext';
import { THEMES } from '../theme/tokens';
import type { RootStackParamList } from '../navigation/types';
import { canSubmitCampaignAction } from '../../../../src/application/campaign/actionAvailability';
import type { ActionChoice } from '../features/play/types';

type InfoTab = 'character' | 'party' | 'quests' | 'items' | 'knowledge';

export function PlayScreen(): React.JSX.Element {
  const { themeIdForWorld } = useTheme();
  const controller = usePlayController();
  return (
    <ThemeScope themeId={themeIdForWorld(controller.projection?.worldId ?? null)}>
      <PlayScreenBody controller={controller} />
    </ThemeScope>
  );
}

function PlayScreenBody(props: { controller: ReturnType<typeof usePlayController> }): React.JSX.Element {
  const { theme, themeIdForWorld } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const controller = props.controller;
  const {
    campaignId, branchId, projection: view, turns, intent, setIntent, busy, error, notice, encounter,
    sceneEncounterOptions, submit, partyCall, encounterCall,
  } = controller;
  const [portraitSlot,setPortrait]=useState<number>();
  useEffect(()=>{
    let live=true;
    void AsyncStorage.getItem('shineword.ui.portrait.'+campaignId).then(v=>{
      if(live)setPortrait(v&&/^[0-9]$/.test(v)?Number(v):undefined);
    }).catch(()=>undefined);
    return ()=>{live=false;};
  },[campaignId]);
  const [reviewing,setReviewing]=useState(false);
  const [jump,setJump]=useState(0);
  const [preview,setPreview]=useState(false);
  const [zone,setZone]=useState<string>();
  const [pawn,setPawn]=useState<string>();
  const [skipped,setSkipped]=useState(false);
  const [freshTurnId,setFreshTurnId]=useState<string|null>(null);
  const seenTurnId=React.useRef<string|null>(null);
  const hadBeat=React.useRef(false);
  const {cue,scale}=usePerformance();
  const beat=controller.pendingBeat;
  const combat=encounter?.status==='active';
  const dock=React.useRef<ScrollView>(null);
  useEffect(()=>{if(controller.hits?.length)cue('hit');},[controller.hits]);
  useEffect(()=>{setZone(undefined);},[encounter?.stateVersion]);
  useEffect(()=>{
    if(beat){hadBeat.current=true;return;}
    const latestId=turns.at(-1)?.turnId??null;
    if(hadBeat.current&&latestId&&latestId!==seenTurnId.current){
      hadBeat.current=false;
      setFreshTurnId(latestId);
      setSkipped(false);
    }else if(!hadBeat.current){
      setSkipped(false);
    }
    seenTurnId.current=latestId;
  },[beat,turns]);
  useEffect(()=>{
    if(!freshTurnId)return;
    if(!scale||skipped){setFreshTurnId(null);return;}
    const timer=setTimeout(()=>setFreshTurnId(null),Math.round(1400*scale));
    return ()=>clearTimeout(timer);
  },[freshTurnId,scale,skipped]);
  const [infoOpen, setInfoOpen] = useState(false);
  const [infoTab, setInfoTab] = useState<InfoTab>('character');
  const [targetPickerOpen, setTargetPickerOpen] = useState(false);
  const [scenePickerOpen, setScenePickerOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [moreAction, setMoreAction] = useState<'short' | 'long' | 'export' | 'rewind' | null>(null);
  const [rewoundBranch, setRewoundBranch] = useState<{ branchId: string; stateVersion: number } | null>(null);
  useEffect(() => { setRewoundBranch(null); }, [branchId]);
  const [progressExpanded, setProgressExpanded] = useState(false);
  const [goalDraft, setGoalDraft] = useState<string | null>(null);
  /** An unknown-outcome replan needs its own explicit authorisation, in place. */
  const [approval, setApproval] = useState<{ fingerprint: string; message: string } | null>(null);
  const [keyboardVisible, setKeyboardVisible] = useState(Keyboard.isVisible());
  const [editing, setEditing] = useState(false);
  useEffect(()=>{
    if(!infoOpen&&!moreOpen&&!zone)return;
    const back=BackHandler.addEventListener('hardwareBackPress',()=>{
      if(infoOpen){setInfoOpen(false);setPawn(undefined);}
      else if(moreOpen)setMoreOpen(false);
      else setZone(undefined);
      return true;
    });
    return ()=>back.remove();
  },[infoOpen,moreOpen,zone]);
  const campaignProgress = useCampaignProgress(campaignId, branchId, view?.stateVersion, notice);
  const closeProgress = (): void => {
    Keyboard.dismiss();
    setProgressExpanded(false);
    setGoalDraft(null);
  };

  const confirmUnknownReplan = (): void => {
    void (async () => {
      try {
        const preview = await controller.previewReplanReplay();
        if (!preview.approvalFingerprint) throw new Error('无法核对这次主线规划的冻结材料和请求账本。');
        setApproval({
          fingerprint: preview.approvalFingerprint,
          message: preview.alreadyApproved
            ? '已存在与当前配置、存档和请求记录匹配的确认。继续会运行关联任务；如果该任务本身结果未知，不会自动再次发送。'
            : `原规划结果未知，可能已经计费。当前状态与冻结材料仍匹配；确认会保留原记录并追加关联审计，最多再使用 ${preview.remainingPhysicalRequestBudget} 个计划内请求。只有确认后才会派发。`,
        });
      } catch (error) {
        controller.setError(error instanceof Error ? error.message : String(error));
      }
    })();
  };

  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', () => setKeyboardVisible(true));
    const hidden = Keyboard.addListener('keyboardDidHide', () => setKeyboardVisible(false));
    recordStartupEvent('play_first_render', { hasProjection: view !== null });
    return () => { shown.remove(); hidden.remove(); };
  }, []);

  const latestGuidance = controller.guidance;
  const choices = useContextualActions({
    projection: view,
    encounter,
    sceneEncounters: sceneEncounterOptions,
  });
  const actChoiceCount = choices.filter(choice => choice.kind === 'act').length;
  const guidanceStepCount = latestGuidance?.steps.length ?? 0;
  const firstActionEmitted = React.useRef(false);
  useEffect(() => {
    if (!firstActionEmitted.current && view && !busy && actChoiceCount + guidanceStepCount > 0) {
      firstActionEmitted.current = true;
      recordStartupEvent('first_action_enabled', { actChoices: actChoiceCount, guidanceSteps: guidanceStepCount });
    }
  }, [view, busy, actChoiceCount, guidanceStepCount]);

  const openInfo = (tab: InfoTab): void => {
    setInfoTab(tab);
    setInfoOpen(true);
  };

  const attackTarget = (targetActorId: string): void => {
    if (!encounter) return;
    setTargetPickerOpen(false);
    void controller.checkAttackTarget(encounter.encounterId, targetActorId).then(availability => {
      if (!availability.allowed) {
        controller.setError(availability.explanation ?? '当前规则条件不允许攻击。');
        return;
      }
      return encounterCall(session => session.encounterAttack({
        campaignId,
        branchId,
        encounterId: encounter.encounterId,
        targetId: targetActorId,
        requestId: controller.combat.requestId('attack', targetActorId),
      }));
    }).catch(e => controller.setError(e instanceof Error ? e.message : String(e)));
  };

  const onChoose = (choice: ActionChoice): void => {
    switch (choice.kind) {
      case 'act':
        void submit(choice.intent);
        return;
      case 'inspect':
        if (choice.target === 'knowledge') openInfo('knowledge');
        else if (choice.target === 'quests') openInfo('quests');
        else if (choice.target === 'combatants') setTargetPickerOpen(true);
        else if (choice.target === 'scene_encounters') setScenePickerOpen(true);
        else openInfo('character');
        return;
      case 'start_encounter':
        void controller.beginSceneEncounter(choice.sceneEntryId);
        return;
      case 'attack':
        attackTarget(choice.targetActorId);
        return;
      case 'rescue':
        if (!encounter) return;
        void encounterCall(session => session.encounterRescue({
          campaignId,
          branchId,
          encounterId: encounter.encounterId,
          targetId: choice.targetActorId,
          requestId: controller.combat.requestId('rescue', choice.targetActorId),
        }));
        return;
      case 'retreat':
        if (!encounter) return;
        void encounterCall(session => session.encounterRetreat({
          campaignId,
          branchId,
          encounterId: encounter.encounterId,
          requestId: controller.combat.requestId('retreat'),
        }));
    }
  };

  const hostiles = encounter?.actors.filter(actor => actor.side === 'hostile' && actor.hp > 0) ?? [];
  const recovery = controller.recovery;
  const [consent,setConsent]=useState<string[]>([]);
  useEffect(()=>{setConsent([]);},[recovery]);
  const recoveryLocked = !!recovery && (recovery.frozen || recovery.unknownAttemptIds.length > 0);
  const campaignActionDisabled = !view || !canSubmitCampaignAction(view.campaignStatus);
  const stale = !!latestGuidance && !!view && latestGuidance.decisionPoint.stateVersion !== view.stateVersion;
  const worldTheme = THEMES[themeIdForWorld(view?.worldId ?? null)];
  const control = { disabled: busy, wrapLabel: true, style: { minHeight: 48 } } as const;

  const actionArea = (
    <PlayActionArea
      dock={dock} onPreview={setPreview}
      tactics={combat?<CombatActions controller={controller} zoneId={zone} onCancel={()=>setZone(undefined)} onAttack={attackTarget}/>:null}
      steps={latestGuidance?.steps ?? []}
      allSteps={controller.decision?.steps ?? latestGuidance?.steps ?? []}
      choices={choices}
      stale={stale}
      disabled={busy || recoveryLocked || !view || campaignActionDisabled}
      busy={busy}
      encounterActive={encounter?.status === 'active'}
      keyboardVisible={keyboardVisible}
      intent={intent}
      clarifyIntent={controller.clarifyIntent}
      onChangeIntent={controller.onChangeIntent}
      onSubmitIntent={() => void submit()}
      onSubmitStep={controller.submitGuidanceStep}
      onChoose={onChoose}
      onEditingChange={setEditing}
    />
  );

  const feedHeader = campaignProgress && !keyboardVisible ? (
    <CampaignProgressCard
      progress={campaignProgress}
      expanded={false}
      preparing={notice?.startsWith('后续主线准备中') ?? false}
      onToggle={() => { Keyboard.dismiss(); setProgressExpanded(true); }} />
  ) : null;

  const feedFooter = !recoveryLocked ? (
    <>
      {notice && !keyboardVisible ? <StatusBanner tone="info" message={notice} /> : null}
      {error ? <StatusBanner tone="error" title="操作未完成" message={error} /> : null}
      {controller.hits?.map(hit=><Text key={hit.actorId} style={{color:theme.accentOnBase}}>{hit.name} · 气血 −{hit.lost}</Text>)}
      {beat?<View style={{gap:8}}>
        <Echo text={beat.intent}/>
        {beat.roll?<DiceResult dice={beat.roll} animate={!skipped&&!beat.roll.reused}/>:null}
        {beat.text?<Text style={[typeStyle(theme,theme.type.story),{color:theme.text.primary}]}>{beat.text}</Text>:null}
      </View>:null}
    </>
  ) : null;

  return (
    <ScreenShell bottom>
      <View style={{flex:1,maxWidth:560,width:'100%',alignSelf:'center'}} pointerEvents={infoOpen?'none':'auto'}
        importantForAccessibility={infoOpen?'no-hide-descendants':'auto'}>
      <DynamicStage scene="neutral" portraitSlot={portraitSlot}
        mood={combat?'danger':/集市|商街|人群|市集/.test(turns.at(-1)?.text??'')?'market':
          /清晨|日出|晨曦|休整/.test(turns.at(-1)?.text??'')?'dawn':/危险|对峙|追杀/.test(turns.at(-1)?.text??'')?'danger':'night'} paused={infoOpen||moreOpen||progressExpanded||targetPickerOpen||scenePickerOpen}
        compact={editing||keyboardVisible||preview||reviewing||recoveryLocked} actor={view?.player?.name}
        status="状态" onStatus={()=>openInfo('character')} onBag={()=>openInfo('items')}
        battle={combat&&!keyboardVisible&&!recoveryLocked?<EncounterHud controller={controller}
          playerSlot={portraitSlot}
          onZone={id=>{setZone(id);dock.current?.scrollTo({y:0,animated:false});}}
          onSelectActor={id=>{setPawn(id);openInfo('character');}}/>:undefined}
        header={<PlayHeader
        title={view?.title ?? '故事'}
        clockSeconds={view?.clockSeconds ?? null}
        onBack={() => {
          // Back returns to wherever the player came from; only the explicit
          // 「回到冒险」 in 更多 goes to the adventure home.
          if (navigation.canGoBack()) navigation.goBack();
          else navigation.popTo('Tabs', { screen: 'Campaigns' });
        }}
        onJournal={() => openInfo(infoTab)}
        onMore={() => setMoreOpen(true)}
        busy={busy}
        compact={keyboardVisible}
      />}/>

      <PlayPanel visible={progressExpanded} title="战役主线" onClose={closeProgress}>
        <CampaignProgressCard progress={campaignProgress} expanded onToggle={closeProgress} busy={busy || recoveryLocked}
          preparing={notice?.startsWith('后续主线准备中') ?? false}
          onPauseResume={() => void partyCall(async session => { await session.setCampaignStatus({ campaignId, branchId, status: campaignProgress?.status === 'paused' ? 'active' : 'paused' }); })}
          onAdjustGoal={() => setGoalDraft(campaignProgress?.currentObjective ?? '')}
          onReplan={() => {
            controller.setNotice('后续主线准备中…');
            void partyCall(async session => {
              try {
                const status = await session.runCampaignReplan(campaignId, branchId);
                controller.setNotice(status === 'no_change' ? '当前没有需要处理的主线修订。'
                  : status === 'stale' ? '局势已变化，本次主线准备结果已作废。' : '后续主线已准备。');
              } catch (error) {
                controller.setNotice('后续主线准备尚未完成，请在主线面板查看状态后重试。');
                throw error;
              }
            });
          }}
          onResumeUnknownReplan={confirmUnknownReplan} />
        {approval ? (
          <View style={{ gap: theme.space.sm }}>
            <StatusBanner tone="warning" title="确认恢复未知主线规划？" message={approval.message} />
            <View style={{ flexDirection: 'row', gap: theme.space.md }}>
              <Button
                label="取消"
                variant="secondary"
                wrapLabel
                style={{ minHeight: 48, flex: 1 }}
                testID="replan-approval-cancel"
                onPress={() => setApproval(null)}
              />
              <Button
                label="确认并恢复"
                wrapLabel
                style={{ minHeight: 48, flex: 1 }}
                testID="replan-approval-confirm"
                onPress={() => {
                  const fingerprint = approval.fingerprint;
                  setApproval(null);
                  void controller.confirmReplanReplay(fingerprint);
                }}
              />
            </View>
          </View>
        ) : null}
        {goalDraft !== null ? <View style={{ gap: theme.space.sm }}>
          <TextField label="这次想做什么" value={goalDraft} onChangeText={setGoalDraft} multiline disabled={busy} />
          <Button label="采用新目标并规划" disabled={busy || recoveryLocked || !goalDraft.trim()} onPress={() => void partyCall(async session => {
            await session.changeCampaignGoal({ campaignId, branchId, newGoal: goalDraft.trim(), newRawIntent: goalDraft });
            setGoalDraft(null);
            await session.runCampaignReplan(campaignId, branchId);
          })} testID="campaign-adopt-goal" />
        </View> : null}
      </PlayPanel>

      <StoryTheater skip={(beat?.roll||freshTurnId)&&!skipped&&!reviewing?()=>{setSkipped(true);setFreshTurnId(null);}:undefined}>
      <NarrativeFeed onReview={setReviewing} jump={jump}
        turns={turns}
        freshTurnId={freshTurnId}
        skipReveal={skipped}
        goal={view?.goal ?? ''}
        busy={busy}
        header={feedHeader}
        footer={feedFooter}
        pinEnd={editing || keyboardVisible || busy}
        keyboardVisible={keyboardVisible}
      />

      </StoryTheater>
      {!recoveryLocked?<ThumbActionDock editing={keyboardVisible||editing} expanded={preview||Boolean(zone)} reviewing={reviewing&&!editing}
        onReturn={()=>{setReviewing(false);setJump(j=>j+1);}}>
        {actionArea}
      </ThumbActionDock>:null}
      {recoveryLocked ? (
        <ScrollView style={{maxHeight:"58%"}} contentContainerStyle={{ paddingHorizontal: theme.space.lg, gap: theme.space.sm }}>
          {recovery.roll?<DiceResult dice={recovery.roll}/>:null}
          <StatusBanner tone="info" title="有一回合尚未完成" message={recovery.unknownAttemptIds.length
            ? '上次云端生成结果未知，可能已经计费。再发一次可能再次计费；原行动和已记录的骰点会保留。'
            : '已保存原行动与检定结果，可继续完成这一回合。'} />
          {recovery.unknownAttemptIds.map((id,i)=><Button key={id} wrapLabel variant="secondary"
            testID={'approve-attempt-'+i} selected={consent.includes(id)} disabled={busy}
            label={(consent.includes(id)?'✓ ':'')+'允许重新发送第 '+(i+1)+' 项未知请求，可能再次计费'}
            onPress={()=>setConsent(prev=>prev.includes(id)?prev.filter(x=>x!==id):[...prev,id])}/>)}
          <View style={{flexDirection:'row',gap:theme.space.md}}>
            <Button
              label="稍后再说"
              variant="secondary"
              wrapLabel
              style={{ minHeight: 48, flex: 1 }}
              testID="play-recover-later"
              onPress={() => navigation.popTo('Tabs', { screen: 'Campaigns' })}
            />
            <Button
              label={recovery.unknownAttemptIds.length ? '确认再发一次' : '继续这一回合'}
              wrapLabel
              style={{ minHeight: 48, flex: 1 }}
              onPress={() => void controller.recoverTurn()}
              disabled={busy || !recovery.intent || !recovery.unknownAttemptIds.every(id=>consent.includes(id))}
              testID="play-recover-turn"
            />
          </View>
          {notice ? <StatusBanner tone="info" message={notice} /> : null}
          {error ? <StatusBanner tone="error" title="操作未完成" message={error} /> : null}
        </ScrollView>
      ) : null}

      <PlayPanel
        visible={targetPickerOpen}
        title="选择攻击目标"
        subtitle="选择目标后先检查射程与行动资格，再执行攻击。"
        onClose={() => setTargetPickerOpen(false)}>
        {hostiles.length > 0 ? (
          <View style={{ gap: theme.space.sm }}>
            {hostiles.map(actor => (
              <Button
                key={actor.actorId}
                label={`攻击 ${actor.name}`}
                block
                disabled={busy}
                onPress={() => attackTarget(actor.actorId)}
                accessibilityLabel={`选择攻击目标：${actor.name}`}
                testID={`target-choice-${actor.actorId}`}
              />
            ))}
          </View>
        ) : (
          <Text style={[typeStyle(theme, theme.type.body), { color: theme.onRaised.secondary }]}>
            当前没有可选择的敌对目标。
          </Text>
        )}
      </PlayPanel>

      <PlayPanel
        visible={scenePickerOpen}
        title="当前场景的冲突"
        subtitle="只列出世界包明确标记的场景与角色资格。"
        onClose={() => setScenePickerOpen(false)}>
        {sceneEncounterOptions.length > 0 ? (
          <View style={{ gap: theme.space.sm }}>
            {sceneEncounterOptions.map(option => (
              <Button
                key={option.sceneEntryId}
                label={`进入冲突：${option.sceneName}`}
                block
                disabled={busy}
                onPress={() => {
                  setScenePickerOpen(false);
                  void controller.beginSceneEncounter(option.sceneEntryId);
                }}
              />
            ))}
          </View>
        ) : (
          <Text style={[typeStyle(theme, theme.type.body), { color: theme.onRaised.secondary }]}>
            当前地点没有公开且明确标记的冲突资格，暂不提供遭遇入口。
          </Text>
        )}
      </PlayPanel>

      </View>
      <GameInfoPanel actor={pawn} remember={setInfoTab}
        controller={controller}
        visible={infoOpen}
        initialTab={infoTab}
        onClose={() => {setInfoOpen(false);setPawn(undefined);}}
      />

      {moreOpen ? (
        <View style={[styles.overlay, { backgroundColor: theme.bg.base, top: insets.top }]}>
          <StoryHeader
            location="更多"
            onBack={() => setMoreOpen(false)}
            onJournal={() => setMoreOpen(false)}
            onMore={() => setMoreOpen(false)}
            hideActions
          />
          <ScrollView contentContainerStyle={{ padding: theme.space.lg, gap: theme.space.md }}>
            {busy && !moreAction ? (
              <View testID="more-turn-busy">
                <StatusBanner tone="info" message="当前有行动正在结算，结算完成后可执行休息、导出或回退。" />
              </View>
            ) : null}
            {notice ? (
              <View testID="more-notice">
                <StatusBanner tone="info" message={notice} />
              </View>
            ) : null}
            {error ? (
              <View testID="more-error">
                <StatusBanner tone="error" title="操作未完成" message={error} />
              </View>
            ) : null}
            <Card>
              <SectionHeader title="休息与存档" subtitle="休息会推进世界时间" />
              <View style={{ gap: theme.space.sm, marginTop: theme.space.sm }}>
                <Button
                  {...control}
                  variant="secondary"
                  label={moreAction === 'short' ? '短休中…' : '短休'}
                  onPress={() => {
                    setMoreAction('short');
                    void controller.rest('short').finally(() => setMoreAction(null));
                  }}
                  testID="menu-short-rest"
                />
                <Button
                  {...control}
                  variant="secondary"
                  label={moreAction === 'long' ? '长休中…' : '长休'}
                  onPress={() => {
                    setMoreAction('long');
                    void controller.rest('long').finally(() => setMoreAction(null));
                  }}
                  testID="menu-long-rest"
                />
                <Button
                  {...control}
                  variant="secondary"
                  label={moreAction === 'export' ? '导出中…' : '导出存档'}
                  onPress={() => {
                    setMoreAction('export');
                    void controller.exportSave().finally(() => setMoreAction(null));
                  }}
                  testID="menu-export-save"
                />
              </View>
            </Card>

            <Card>
              <SectionHeader title="回退" subtitle="创建新分支，不覆盖当前历史" />
              <Text style={[typeStyle(theme, theme.type.cost), { color: theme.onRaised.secondary, marginTop: theme.space.xs }]}>
                回退会从上一状态版本「新建一条分支」，当前分支与其历史完整保留，可随时切回。
              </Text>
              <View style={{ gap: theme.space.sm, marginTop: theme.space.sm }}>
                <Button
                  {...control}
                  variant="secondary"
                  label={
                    moreAction === 'rewind'
                      ? '回退中…'
                      : (view?.stateVersion ?? 0) > 0
                        ? `回退到上一状态（v${(view?.stateVersion ?? 1) - 1}）`
                        : '暂无可回退的历史版本'
                  }
                  onPress={() => {
                    setMoreAction('rewind');
                    void controller.rewind()
                      .then(created => { if (created) setRewoundBranch(created); })
                      .finally(() => setMoreAction(null));
                  }}
                  disabled={busy || (view?.stateVersion ?? 0) <= 0}
                  testID="menu-rewind"
                />
                {rewoundBranch ? (
                  <Button
                    {...control}
                    label={`切换到新分支（v${rewoundBranch.stateVersion}）`}
                    onPress={() => {
                      const target = rewoundBranch;
                      setMoreOpen(false);
                      setRewoundBranch(null);
                      navigation.replace('Play', { campaignId, branchId: target.branchId });
                    }}
                    testID="menu-open-rewound-branch"
                  />
                ) : null}
              </View>
            </Card>

            <Card>
              <SectionHeader title="战役信息" subtitle={view?.title ?? '加载中'} />
              <Text style={[typeStyle(theme, theme.type.cost), { color: theme.onRaised.primary }]}>
                {`状态版本：v${view?.stateVersion ?? '–'} · 世界包：r${view?.packageRevision ?? '–'}`}
              </Text>
              {view?.clockSeconds != null ? (
                <Text style={[typeStyle(theme, theme.type.cost), { color: theme.onRaised.primary }]}>
                  {`世界时间：${formatWorldClock(worldTheme.id, view.clockSeconds)}`}
                </Text>
              ) : null}
              <Text style={[typeStyle(theme, theme.type.cost), { color: theme.onRaised.primary }]}>
                {`主题：${worldTheme.label}`}
              </Text>
              <Text style={[typeStyle(theme, theme.type.note), { color: theme.onRaised.secondary }]}>
                {`分支编号：${branchId}`}
              </Text>
              {view?.goal ? (
                <Text style={[typeStyle(theme, theme.type.cost), { color: theme.onRaised.secondary }]}>
                  {`主目标：${view.goal}`}
                </Text>
              ) : null}
            </Card>

            <Button {...control} block variant="secondary" label="回到冒险" testID="menu-exit" onPress={() => {
              setMoreOpen(false);
              navigation.popTo('Tabs', { screen: 'Campaigns' });
            }} />
          </ScrollView>
        </View>
      ) : null}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  overlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
});
