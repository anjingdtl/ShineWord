import AsyncStorage from '@react-native-async-storage/async-storage';
import {DynamicStage} from '../features/story/DynamicStage';
import {Echo,StoryTheater} from '../features/story/StoryTheater';
import {ThumbActionDock} from '../features/story/ThumbActionDock';
import * as spaceBudgetLib from '../features/story/spaceBudget';
import * as v2ModeLib from '../v2UiMode';
import {DiceResult} from '../features/story/DiceResult';
import {ChoiceRow, InlinePreview} from '../features/story/ChoiceList';
import type { OnlineItemBringBack } from '../../../../src/application/campaign/onlineItemIdeas';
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
import { Keyboard, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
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

type InfoTab = 'character' | 'party' | 'quests' | 'items' | 'knowledge' | 'review';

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
  const [brought,setBrought]=useState<OnlineItemBringBack|null>(null);
  const broughtArmedAt=React.useRef(0);
  const [contentBoxH,setContentBoxH]=useState<number>();
  const [stageBoxH,setStageBoxH]=useState<number>();
  const [zone,setZone]=useState<string>();
  const [pawn,setPawn]=useState<string>();
  const [skipped,setSkipped]=useState(false);
  const [freshTurnId,setFreshTurnId]=useState<string|null>(null);
  const seenTurnId=React.useRef<string|null>(null);
  const hadBeat=React.useRef(false);
  const beatActiveRef=React.useRef(false);
  const beatSkippedRef=React.useRef(false);
  const beatBaseTurnIdRef=React.useRef<string|null>(null);
  const {cue,scale}=usePerformance();
  const beat=controller.pendingBeat;
  const combat=encounter?.status==='active';
  const dock=React.useRef<ScrollView>(null);
  useEffect(()=>{if(controller.hits?.length)cue('hit');},[controller.hits]);
  useEffect(()=>{setZone(undefined);},[encounter?.stateVersion]);
  useEffect(()=>{
    beatActiveRef.current=false;beatSkippedRef.current=false;
    setSkipped(false);setFreshTurnId(null);seenTurnId.current=null;
  },[branchId]);
  useEffect(()=>{
    if(beat){
      if(!beatActiveRef.current){
        beatActiveRef.current=true;
        beatSkippedRef.current=false;
        beatBaseTurnIdRef.current=turns.at(-1)?.turnId??null;
        setSkipped(false);
        setFreshTurnId(null);
      }
      hadBeat.current=true;
      return;
    }
    const wasActive=beatActiveRef.current;
    beatActiveRef.current=false;
    const latestId=turns.at(-1)?.turnId??null;
    if(wasActive&&!beatSkippedRef.current&&latestId&&latestId!==seenTurnId.current){
      hadBeat.current=false;
      setFreshTurnId(latestId);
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
  useEffect(() => { setRewoundBranch(null); setBrought(null); }, [branchId]);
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
  const recoveryConsentKey = recovery
    ? `${recovery.expectedStateVersion}:${recovery.unknownAttemptIds.join(',')}`
    : '';
  const [consent,setConsent]=useState<string[]>([]);
  useEffect(()=>{setConsent([]);},[recoveryConsentKey]);
  const recoveryLocked = !!recovery && (recovery.frozen || recovery.unknownAttemptIds.length > 0);
  const campaignActionDisabled = !view || !canSubmitCampaignAction(view.campaignStatus);
  const stale = !!latestGuidance && !!view && latestGuidance.decisionPoint.stateVersion !== view.stateVersion;
  const worldTheme = THEMES[themeIdForWorld(view?.worldId ?? null)];
  const control = { disabled: busy, wrapLabel: true, style: { minHeight: 48 } } as const;

  const winDims = typeof useWindowDimensions === 'function' ? useWindowDimensions() : { height: 720, fontScale: 1 };
  const winH = winDims.height, fontScale = winDims.fontScale;
  const flowSpace = fontScale >= 1.6;
  const insetsBottom = Math.max(insets.bottom, theme.space.sm) + (fontScale >= 1.6 ? theme.space.sm : 0);
  const estContentH = Math.max(200, Math.round(winH - insets.top - insetsBottom));
  const spaceBudget = spaceBudgetLib.computeSpaceBudget?.({
    contentHeight: contentBoxH ?? estContentH,
    windowHeight: winH,
    fontScale,
    battle: combat && !keyboardVisible && !recoveryLocked,
    expanded: preview || Boolean(zone) || Boolean(brought),
    editing,
    keyboardVisible,
    reviewing,
    measuredStageHeight: stageBoxH,
  }) ?? ({
    flow: false, compactStage: false, stageNormalHeight: 147, stageCompactHeight: 56,
    boardMaxHeight: Math.round(winH * 0.26), estimatedStageHeight: 230,
    dockMaxHeight: Math.max(140, Math.round(winH * 0.44)), theaterMinHeight: 116,
  });

  const handleBringBack = (payload: OnlineItemBringBack): void => {
    setInfoOpen(false);
    setPawn(undefined);
    setReviewing(false);
    broughtArmedAt.current = Date.now();
    setBrought(payload);
    dock.current?.scrollTo({ y: 0, animated: false });
  };

  const handleForkVersion = (targetVersion: number): void => {
    if (!controller.rewindTo) return;
    void controller.rewindTo(targetVersion).then((created) => {
      if (created) {
        setInfoOpen(false);
        navigation.replace('Play', { campaignId, branchId: created.branchId });
      }
    });
  };

  const broughtCard = brought && !recoveryLocked ? (
    <View style={{ paddingHorizontal: 10, paddingTop: 10, flexShrink: 0 }}>
      <ChoiceRow
        testID="brought-preview"
        title={brought.step ? brought.step.title : '带回的自写打算'}
        cost={`关联物品：${brought.contextText}`}
        mode="preview"
        expanded
        disabled={busy}
        onPress={() => setBrought(null)}
      >
        <InlinePreview
          lines={[
            ...(brought.step
              ? [
                  { text: `将做的事：${brought.step.firstStepIntent}`, tone: 'accent' as const },
                  ...(brought.step.tradeoffs ? [{ text: `代价：${brought.step.tradeoffs}` }] : []),
                ]
              : [{ text: `将提交的原话：${brought.intentText}`, tone: 'accent' as const }]),
            { text: `使用物品：${brought.contextText}` },
          ]}
          confirmLabel={brought.step ? '确认按此办法执行' : '提交这条自写打算'}
          confirmTestID="brought-confirm"
          collapseTestID="brought-cancel"
          busy={busy}
          onCollapse={() => setBrought(null)}
          onConfirm={() => {
            const ok = Date.now() - broughtArmedAt.current >= 260 && !busy;
            setBrought(null);
            if (!ok) return;
            if (brought.step && latestGuidance) controller.submitGuidanceStep(brought.step);
            else void submit(brought.intentText);
          }}
        />
      </ChoiceRow>
    </View>
  ) : null;

  const actionArea = (
    <PlayActionArea
      dock={dock} onPreview={setPreview} stateVersion={view?.stateVersion} flow={flowSpace}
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
      {controller.hits?.map(hit=><Text key={hit.actorId} style={{color:theme.accentOnBase,fontSize:theme.type.note.fontSize,lineHeight:theme.type.note.lineHeight}}>{hit.name} · 气血 −{hit.lost}</Text>)}
      {beat && turns.at(-1)?.turnId===beatBaseTurnIdRef.current && !skipped ? (
        <View style={{gap:8}}>
          <Echo text={beat.intent}/>
          {beat.roll?<DiceResult dice={beat.roll} animate={!beat.roll.reused}/>:null}
          {beat.text?<Text style={[typeStyle(theme,theme.type.story),{color:theme.text.primary}]}>{beat.text}</Text>:null}
        </View>
      ) : null}
      {beat?.roll && skipped && turns.at(-1)?.turnId===beatBaseTurnIdRef.current
        ? <DiceResult dice={beat.roll} animate={false}/> : null}
      {view && view.campaignStatus !== 'active' ? (
        <Button wrapLabel block variant="secondary" testID="online-ending-review"
          label="回看因果轴与另开路线" onPress={() => openInfo('review')} />
      ) : null}
    </>
  ) : null;

  const stageBlock = (
      <View
        style={spaceBudget.flow ? undefined : { flexShrink: 0 }}
        onLayout={(e) => setStageBoxH(e.nativeEvent.layout.height)}
      >
        <DynamicStage scene="neutral" portraitSlot={portraitSlot}
          mood={combat?'danger':/集市|商街|人群|市集/.test(turns.at(-1)?.text??'')?'market':
            /清晨|日出|晨曦|休整/.test(turns.at(-1)?.text??'')?'dawn':/危险|对峙|追杀/.test(turns.at(-1)?.text??'')?'danger':'night'} paused={infoOpen||moreOpen||progressExpanded||targetPickerOpen||scenePickerOpen}
          compact={spaceBudget.compactStage || keyboardVisible} actor={view?.player?.name}
          status="状态" onStatus={()=>openInfo('character')} onBag={()=>openInfo('items')}
          battle={combat&&!keyboardVisible&&!recoveryLocked?<EncounterHud controller={controller}
            playerSlot={portraitSlot}
            maxHeight={spaceBudget.flow ? undefined : spaceBudget.boardMaxHeight}
            flow={spaceBudget.flow}
            onZone={id=>{setZone(id);if(!spaceBudget.flow)dock.current?.scrollTo({y:0,animated:false});}}
            onSelectActor={id=>{setPawn(id);openInfo('character');}}/>:undefined}
          header={<PlayHeader
            title={view?.title ?? '故事'}
            clockSeconds={view?.clockSeconds ?? null}
            onBack={() => {
              if (navigation.canGoBack()) navigation.goBack();
              else navigation.popTo('Tabs', { screen: 'Campaigns' });
            }}
            onJournal={() => openInfo(infoTab)}
            onMore={() => setMoreOpen(true)}
            busy={busy}
            compact={keyboardVisible}
          />}/>
      </View>
      );
      const skipCallback = (beat||(freshTurnId&&!skipped))&&!reviewing
        ? ()=>{beatSkippedRef.current=true;setSkipped(true);setFreshTurnId(null);}
        : undefined;

      const feedElement = (
        <NarrativeFeed onReview={spaceBudget.flow ? undefined : setReviewing} jump={jump}
          flow={spaceBudget.flow}
          turns={turns}
          freshTurnId={freshTurnId}
          skipReveal={skipped}
          goal={view?.goal ?? ''}
          busy={busy}
          header={feedHeader}
          footer={feedFooter}
          pinEnd={!spaceBudget.flow && (editing || keyboardVisible || busy)}
          keyboardVisible={keyboardVisible}
        />
      );

      const dockElement = !recoveryLocked ? (
        <ThumbActionDock flow={spaceBudget.flow} maxHeightOverride={spaceBudget.dockMaxHeight}
          editing={keyboardVisible||editing} expanded={preview||Boolean(zone)||Boolean(brought)} reviewing={reviewing&&!editing}
          onReturn={()=>{setReviewing(false);setJump(j=>j+1);}}>
          {broughtCard ? (
            <View style={{ flexShrink: 1, minHeight: 0 }}>{broughtCard}{actionArea}</View>
          ) : actionArea}
        </ThumbActionDock>
      ) : null;

      const recoveryElement = recoveryLocked ? (
        <ScrollView style={{ maxHeight: spaceBudget.flow ? undefined : '58%', flexShrink: 1 }} contentContainerStyle={{ paddingHorizontal: theme.space.lg, paddingBottom: theme.space.lg, gap: theme.space.sm }}>
          {recovery!.roll?<DiceResult dice={recovery!.roll}/>:null}
          <StatusBanner tone="info" title="有一回合尚未完成" message={recovery!.unknownAttemptIds.length
            ? '上次云端生成结果未知，可能已经计费。再发一次可能再次计费；原行动和已记录的骰点会保留。'
            : '已保存原行动与检定结果，可继续完成这一回合。'} />
          {recovery!.unknownAttemptIds.map((id,i)=><Button key={id} wrapLabel variant="secondary"
            testID={'approve-attempt-'+i} selected={consent.includes(id)} disabled={busy}
            label={(consent.includes(id)?'✓ ':'')+'允许重新发送第 '+(i+1)+' 项未知请求，可能再次计费'}
            onPress={()=>setConsent(prev=>prev.includes(id)?prev.filter(x=>x!==id):[...prev,id])}/>)}
          <View style={{flexDirection:'row',gap:theme.space.md}}>
            <Button label="稍后再说" variant="secondary" wrapLabel style={{ minHeight: 48, flex: 1 }}
              testID="play-recover-later" onPress={() => navigation.popTo('Tabs', { screen: 'Campaigns' })} />
            <Button label={recovery!.unknownAttemptIds.length ? '确认再发一次' : '继续这一回合'} wrapLabel
              style={{ minHeight: 48, flex: 1 }} onPress={() => void controller.recoverTurn()}
              disabled={busy || !recovery!.intent || !recovery!.unknownAttemptIds.every(id=>consent.includes(id))}
              testID="play-recover-turn" />
          </View>
          {notice ? <StatusBanner tone="info" message={notice} /> : null}
          {error ? <StatusBanner tone="error" title="操作未完成" message={error} /> : null}
        </ScrollView>
      ) : null;

  const buildV2UiMode = typeof v2ModeLib.getBuildV2UiMode === 'function' ? v2ModeLib.getBuildV2UiMode() : 'v2';
  if (buildV2UiMode === 'classic') {
    return (
      <ScreenShell bottom>
        <View style={{ flex: 1, maxWidth: 560, width: '100%', alignSelf: 'center' }}>
          <PlayHeader
            title={view?.title ?? '故事'}
            clockSeconds={view?.clockSeconds ?? null}
            onBack={() => { if (navigation.canGoBack()) navigation.goBack(); else navigation.popTo('Tabs', { screen: 'Campaigns' }); }}
            onJournal={() => openInfo(infoTab)}
            onMore={() => setMoreOpen(true)}
            busy={busy}
            compact={keyboardVisible}
          />
          {!recoveryLocked ? (
            <NarrativeFeed
              turns={turns} freshTurnId={null} skipReveal goal={view?.goal ?? ''} busy={busy}
              header={feedHeader} footer={feedFooter} pinEnd={editing || keyboardVisible || busy}
              keyboardVisible={keyboardVisible}
            />
          ) : null}
          {!recoveryLocked ? actionArea : null}
        </View>
        {moreOpen ? (
          <View style={[styles.overlay, { backgroundColor: theme.bg.base, top: insets.top }]}>
            <StoryHeader location="更多" onBack={() => setMoreOpen(false)} onJournal={() => setMoreOpen(false)} onMore={() => setMoreOpen(false)} hideActions />
            <ScrollView contentContainerStyle={{ padding: theme.space.lg, gap: theme.space.md }}>
              <Button {...control} block variant="secondary" label="短休" wrapLabel onPress={() => { setMoreOpen(false); void controller.rest('short'); }} />
              <Button {...control} block variant="secondary" label="回到冒险" wrapLabel testID="menu-exit" onPress={() => navigation.popTo('Tabs', { screen: 'Campaigns' })} />
            </ScrollView>
          </View>
        ) : null}
        <GameInfoPanel
          actor={pawn} remember={setInfoTab} controller={controller}
          onBringBack={handleBringBack} onForkVersion={handleForkVersion}
          visible={infoOpen} initialTab={infoTab}
          onClose={() => { setInfoOpen(false); setPawn(undefined); }}
        />
      </ScreenShell>
    );
  }

  return (
    <ScreenShell bottom>
      <View style={{flex:1,maxWidth:560,width:'100%',alignSelf:'center'}} pointerEvents={infoOpen?'none':'auto'}
        importantForAccessibility={infoOpen?'no-hide-descendants':'auto'}>
        {spaceBudget.flow ? (
          <ScrollView
            testID="play-flow-scroll"
            style={{ flex: 1, minHeight: 0 }}
            contentContainerStyle={{ paddingBottom: insetsBottom + theme.space.lg, gap: theme.space.sm }}
            keyboardShouldPersistTaps="handled"
          >
            {stageBlock}
            <StoryTheater flow skip={skipCallback}>{feedElement}</StoryTheater>
            {dockElement}
            {recoveryElement}
          </ScrollView>
        ) : (
          <View
            style={{ flex: 1, minHeight: 0 }}
            onLayout={(e) => setContentBoxH(e.nativeEvent.layout.height)}
          >
            {stageBlock}
            {!recoveryLocked ? (
              <StoryTheater skip={skipCallback}>{feedElement}</StoryTheater>
            ) : null}
            {dockElement}
            {recoveryElement}
          </View>
        )}
      </View>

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

      <GameInfoPanel actor={pawn} remember={setInfoTab}
        controller={controller}
        onBringBack={handleBringBack}
        onForkVersion={handleForkVersion}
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
