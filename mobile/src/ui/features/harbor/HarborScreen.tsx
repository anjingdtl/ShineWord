/**
 * HarborScreen — the offline story surface.
 *
 * Reading order is fixed: what just happened, who is waiting, what can be
 * done, and one place to say it in your own words. Everything that is not a
 * decision lives behind 手记 or 更多, so the thumb zone belongs to the story.
 *
 * Nothing here decides anything: previews come from the engine's own
 * `previewDecision`, and a commit re-validates the choice against the current
 * state version before it writes (mobile-ux §04, §08「交互状态和不可越过的边界」).
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BackHandler,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { MovePreview } from '../../../../../src/application/campaign/decisionProjection';
import { phraseIdeas } from '../../../../../src/application/campaign/adventureIdeas';
import { recordStartupEvent } from '../../../../../src/application/observability/startupTrace';
import {
  adventureFeatures,
  beginHarbor,
  forkPoints,
  readAdventure,
  roles,
  type Coordinates,
} from '../../../adventure';
import * as harborDraftStore from '../../../adventure';
import {
  createLocalSession,
  exportCampaignSave,
  holdAuthoredOutbox,
  requestAuthoredOutbox,
} from '../../../runtime';
import { createExportFile, writeExportFile } from '../../../fileBridge';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LAYOUT_RESIZE_COOLDOWN_MS, resolveHarborStageCollapsed } from '../play/playScrollState';
import type { RootStackParamList } from '../../navigation/types';
import { Button } from '../../components/Button';
import { ScreenShell } from '../../components/ScreenShell';
import { TextField } from '../../components/TextField';
import { typeStyle } from '../../components/typography';
import { StatusBanner } from '../../components/StatusBanner';
import { useTheme } from '../../theme';
import { ChoiceRow, InlinePreview, type ChoiceMode, type PreviewLine } from '../story/ChoiceList';
import { DiceResult } from '../story/DiceResult';
import { EndingView } from '../story/EndingView';
import { JournalView, type JournalTab } from '../story/JournalView';
import Animated, { FadeIn } from 'react-native-reanimated';
import { DynamicStage } from '../story/DynamicStage';
import { StoryTheater, Speech, Echo } from '../story/StoryTheater';
import { ThumbActionDock, computeFitScrollY } from '../story/ThumbActionDock';
import { computeSpaceBudget } from '../story/spaceBudget';
import { getBuildV2UiMode } from '../../../ui/v2UiMode';
import { JournalSheet } from '../story/JournalSheet';
import { TimelineReview } from '../story/TimelineReview';
import { usePerformance } from './QuayResponse';
import { type SceneId } from '../story/SceneArt';
import { StoryHeader } from '../story/StoryHeader';
import type { Page, Scenes, Step } from '../story/types';
import { readResponse, reportPage, setResponse } from './QuayResponse';
import { useReadingAnchor } from './useReadingAnchor';

type Sub = { kind: 'journal'; tab: JournalTab; focus?: number } | { kind: 'more' };

const KNOWN_SCENES: readonly SceneId[] = [
  'ticket',
  'counter',
  'errand',
  'depart',
  'ending-two',
  'ending-alone',
  'ending-stay',
  'neutral',
];
/** A commit button must never appear under the tap that opened it. */
const ARM_MS = 260;
export const RISK_GUIDE_STORAGE_KEY = 'shineword.ui.riskGuideSeen.v1';

function persistRiskGuideFlag(): void {
  try {
    void Promise.resolve(AsyncStorage.setItem?.(RISK_GUIDE_STORAGE_KEY, '1')).catch(() => {});
  } catch { /* optional preference storage */ }
}

export function HarborScreen({ at, forked }: { at: Coordinates; forked?: boolean }) {
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { theme: t } = useTheme();
  const insets = useSafeAreaInsets();
  const { height: winH, fontScale } = useWindowDimensions();
  const flow = fontScale >= 1.6;
  const dockY = useRef(0);
  const { scale, cue } = usePerformance();
  const lastTab = useRef<JournalTab>('people');
  const reader = useRef<ScrollView>(null);
  const oldScene = useRef<SceneId | undefined>(undefined);
  const [beat, setBeat] = useState(4);
  const [scrolled, setScrolled] = useState(false);
  const scrolledRef = useRef(false);
  const scrollGuardUntil = useRef(0);
  const [reviewing, setReviewing] = useState(false);
  const ref = useRef<ScrollView>(null);
  const { title: heading, read } = useReadingAnchor();
  const writing = useRef(false);
  const armedAt = useRef(0);
  /** The version a preview was opened at; a confirm may never outlive it. */
  const openedVersion = useRef(-1);
  /** Only the newest history read may land; a slower earlier answer is dropped. */
  const historyToken = useRef(0);
  const rowBox = useRef(new Map<string, { y: number; height: number; offsetRef?: { current: number } }>());
  /** Where the self-written editor block starts inside the column. */
  const editY = useRef(0);
  const columnY = useRef(0);
  const viewport = useRef(0);
  const scrollY = useRef(0);
  const started = useRef<number | undefined>(undefined);
  const announced = useRef(-1);
  const [page, setPage] = useState<Page>();
  const [open, setOpen] = useState<string>();
  const [openContext, setOpenContext] = useState<string>();
  /** Whether the open preview came from typed words or from a pick in 手记. */
  const [openKind, setOpenKind] = useState<'words' | 'pick'>('pick');
  const [historyBusy, setHistoryBusy] = useState(false);
  const [sub, setSub] = useState<Sub>();
  const [branches, setBranches] = useState<number[]>([]);
  const [scenes, setScenes] = useState<Scenes>();
  const [draft, setDraft] = useState('');
  const draftWriteChain = useRef<Promise<unknown>>(Promise.resolve());
  const draftLoadedKey = useRef('');
  const latestDraftRef = useRef('');
  const [guideNoteOpen, setGuideNoteOpen] = useState(false);
  const riskGuideSeenRef = useRef(false);
  const [editing, setEditing] = useState(false);
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [contentBoxH, setContentBoxH] = useState<number>();
  const [stageBoxH, setStageBoxH] = useState<number>();
  const stageBoxHRef = useRef<number | undefined>(undefined);
  const [all, showAll] = useState(false);
  const [blockedOpen, showBlocked] = useState(false);
  const [cues, setCues] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  /** A fresh fork says so once, so the new line is never mistaken for the old. */
  const [forkNote, setForkNote] = useState(forked === true);
  latestDraftRef.current = draft;
  const story = page?.story;
  const previous = page?.previous;
  useEffect(() => {
    if (beat >= 4) return;
    if (!scale) {
      setBeat(4);
      return;
    }
    const duration = [120, previous?.dice ? 900 : 0, 380, 320][beat];
    if (beat === 2 && previous?.changes.length) cue('gain');
    const timer = setTimeout(() => setBeat(beat + 1), duration * scale);
    return () => clearTimeout(timer);
  }, [beat, scale, previous]);
  const home = () => {
    if (draft.trim()) persistDraftValue(draft);
    nav.popTo('Tabs', { screen: 'Campaigns' });
  };

  const live = useRef({ editing, open, sub });
  live.current = { editing, open, sub };

  useEffect(() => {
    let alive = true;
    try {
      void Promise.resolve(AsyncStorage.getItem?.(RISK_GUIDE_STORAGE_KEY))
        .then((v) => { if (v != null || !riskGuideSeenRef.current) riskGuideSeenRef.current = v === '1'; })
        .catch(() => {});
    } catch { /* optional preference storage */ }
    readResponse()
      .then((on) => {
        if (alive) setCues(on);
      })
      .catch(() => undefined);
    readAdventure(at)
      .then((next) => {
        if (!alive) return;
        setPage(next);
        if (next.version > 0 && !next.recoveryOnly) requestAuthoredOutbox();
      })
      .catch((e) => {
        if (alive) setError(e instanceof Error ? e.message : '未能读档。');
      });
    return () => {
      alive = false;
    };
  }, [at]);

  function persistDraftValue(text: string): void {
    if (!page) return;
    const ver = page.version;
    const writer = harborDraftStore.writeHarborDraft;
    if (typeof writer !== 'function') return;
    draftWriteChain.current = draftWriteChain.current
      .then(() => writer(at, ver, text))
      .catch(() => undefined);
  }

  // Restore self-written draft only for the exact same campaign, branch and version.
  useEffect(() => {
    if (!page) return;
    const key = `${at.campaignId}:${at.branchId}:${page.version}`;
    if (draftLoadedKey.current === key) return;
    draftLoadedKey.current = key;
    let alive = true;
    const loader = harborDraftStore.readHarborDraft;
    if (typeof loader !== 'function') return () => { alive = false; };
    void Promise.resolve(loader(at, page.version))
      .then((saved) => {
        if (!alive || !saved || saved.version !== page.version || !saved.text) return;
        setDraft((prev) => {
          if (prev) return prev;
          latestDraftRef.current = saved.text;
          return saved.text;
        });
      })
      .catch(() => undefined);
    return () => { alive = false; };
  }, [at.campaignId, at.branchId, page?.version]);

  // A new committed version anchors on its first new result; a re-read at the
  // same version (after a failure) leaves the reader where they were.
  useEffect(() => {
    if (!page || busy) return;
    const frame = requestAnimationFrame(() => {
      if (announced.current === page.version) return;
      announced.current = page.version;
      ref.current?.scrollTo({ y: 0, animated: false });
      read(false);
      reader.current?.scrollTo({ y: 0, animated: false });
      reportPage(page, started.current, cues, t.audio.packId);
      started.current = undefined;
    });
    return () => cancelAnimationFrame(frame);
  }, [page, busy, cues, read]);

  // The soft keyboard changes the window height, and the picture above the rows
  // is sized from that height, so everything below it moves when the keyboard
  // closes. A preview fitted while the keyboard was up was therefore measured
  // against a layout that no longer exists, and its own confirm button ended up
  // just below the fold. Fitting again whenever the window height moves keeps
  // the open row and its confirm button in view.
  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => requestAnimationFrame(() => fit(open)));
    return () => cancelAnimationFrame(frame);
  }, [open, winH]);

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboardVisible(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardVisible(false));
    return () => { show.remove(); hide.remove(); };
  }, []);

  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      if (writing.current) return true;
      const now = live.current;
      // Only the layer the player can actually see answers first: an overlay hides
      // everything under it, so its own back must never reach the hidden preview.
      if (now.sub) {
        setSub(undefined);
        if (now.open) reveal(now.open);
        return true;
      }
      if (now.open) {
        setOpen(undefined);
        setOpenContext(undefined);
        setGuideNoteOpen(false);
        return true;
      }
      if (now.editing) {
        setEditing(false);
        return true;
      }
      return false;
    });
    return () => listener.remove();
  }, []);

  async function guarded(label: string, operation: () => Promise<void>) {
    if (writing.current) return;
    writing.current = true;
    const release = holdAuthoredOutbox();
    setBusy(label);
    setFeedback('');
    setError('');
    try {
      await operation();
    } catch (e) {
      if (started.current != null)
        recordStartupEvent('quay_error', { elapsedMs: Math.round(Date.now() - started.current) });
      started.current = undefined;
      setOpen(undefined);
      setOpenContext(undefined);
      const next = await readAdventure(at).catch(() => undefined);
      setPage(next);
      const raw = e instanceof Error ? e.message : '';
      setError(
        raw.includes('局面已变化')
          ? '情况变了，请再看一次现在的办法。'
          : raw || '暂时无法继续。进度仍在，请重新读档。',
      );
    } finally {
      writing.current = false;
      setBusy('');
      release();
    }
  }

  async function commit(move?: MovePreview) {
    started.current = Date.now();
    recordStartupEvent('quay_commit', { step: page?.version ?? null, recovery: !!page?.resume });
    await guarded('正在写下你的决定…', async () => {
      const session = await createLocalSession();
      if (page?.resume) {
        await session.playTurn({ ...at, intent: page.resume.intent, turnIdOverride: page.resume.turnId });
      } else {
        if (!move || !page) throw new Error('这一步现在还不能做，请换一个办法。');
        // Re-validate against the current version: the row hint was derived
        // when the page was read, and the commit must never trust a stale one.
        const fresh = await session.previewMove({
          ...at,
          candidateRef: move.step.candidateRef,
          stateVersion: page.version,
        });
        if (fresh.adjudication !== 'fixed') throw new Error('这一步现在还不能做，请换一个办法。');
        await session.playTurn({ ...at, intent: fresh.step.firstStepIntent, guidanceChoice: fresh.choice });
      }
      const next = await readAdventure(at);
      setOpen(undefined);
      setOpenContext(undefined);
      setSub(undefined);
      showAll(false);
      showBlocked(false);
      setEditing(false);
      setDraft('');
      latestDraftRef.current = '';
      const clearer = harborDraftStore.clearHarborDraft;
      if (typeof clearer === 'function') await clearer(at).catch(() => undefined);
      setForkNote(false);
      // What the review tab cached belongs to the story before this decision.
      oldScene.current = scene;
      setBeat(scale ? 0 : 4);
      scrolledRef.current = false;
      scrollGuardUntil.current = Date.now() + LAYOUT_RESIZE_COOLDOWN_MS;
      setScrolled(false);
      setReviewing(false);
      setScenes(undefined);
      setPage(move && next.previous ? { ...next, previous: { ...next.previous, label: move.step.title } } : next);
    });
  }

  const previews = page?.previews ?? [];
  const byRef = useMemo(() => new Map(previews.map((move) => [move.step.candidateRef, move])), [previews]);
  const rows = (page?.steps ?? []).map((step) => ({ step, move: byRef.get(step.candidateRef) }));
  const executable = rows.filter((row) => row.step.availability === 'available' && row.move);
  const featured = (page?.featuredRefs ?? [])
    .map((ref_) => executable.find((row) => row.step.candidateRef === ref_))
    .filter((row): row is { step: Step; move: MovePreview } => !!row);
  const maxFeaturedShown = fontScale < 1.3 && winH < 800 ? 2 : featured.length;
  const shownFeatured = featured.slice(0, maxFeaturedShown);
  const others = executable.filter((row) => !shownFeatured.includes(row as never));
  const blockedRows = rows.filter((row) => row.step.availability !== 'available');
  const lastStep = !!story && !!page && page.version === story.total - 1;

  function modeFor(row: { step: Step; move?: MovePreview }): ChoiceMode {
    if (row.step.availability !== 'available' || !row.move || row.move.adjudication === 'prepare')
      return 'blocked';
    return row.move.confirm || row.move.adjudication !== 'fixed' ? 'preview' : 'direct';
  }

  function markerFor(move: MovePreview): string | undefined {
    if (move.adjudication !== 'fixed') return '先核对';
    if (!move.confirm) return undefined;
    if (lastStep) return '将结束';
    if (story?.remaining === 1) return '用最后一号';
    if (move.check) return '掷骰';
    return '看风险';
  }

  function previewLines(
    move: MovePreview,
    step: Step,
    context?: string,
    kind: 'words' | 'pick' = 'pick',
  ): PreviewLine[] {
    const lines: PreviewLine[] = [];
    if (context) lines.push({ text: `${kind === 'words' ? '你的原话' : '你选的'}：${context}` });
    if (move.adjudication !== 'fixed') {
      lines.push({ text: move.price, tone: 'accent' });
      return lines;
    }
    // A picked or self-written candidate names the one action it would run, so a
    // similar-looking phrase can never stand in for an authorisation.
    if (context) lines.push({ text: `将只做这一件：${step.title}`, tone: 'accent' });
    if (move.check) {
      lines.push({ text: `成功机会 ${Math.round(move.check.probability * 100)}%`, tone: 'accent' });
      lines.push({
        text: `掷 ${move.check.diceCount} 枚 ${move.check.dieSides} 面骰，取最高。达到 ${move.check.difficulty} 点就成功。`,
      });
    }
    if (story?.remaining != null) {
      lines.push({
        text:
          story.remaining === 1
            ? '这是最后一个号，用掉就没有了。'
            : `用掉 1 个号，之后还剩 ${story.remaining - 1} 个。`,
        tone: move.check ? 'normal' : 'accent',
      });
    }
    if (lastStep) lines.push({ text: '这是最后一次决定，做完故事就落幕。', tone: 'accent' });
    if (context && kind === 'words') {
      lines.push({ text: '只做上面这一件。不同于你的想法，就再改一改。' });
    }
    return lines;
  }

  function confirmLabel(move: MovePreview): string {
    if (move.check) return story?.remaining != null ? '用一个号，掷骰' : '掷骰';
    if (story?.remaining === 1) return '用最后一个号';
    return '就这么做';
  }

  function choose(step: Step, context?: string, kind: 'words' | 'pick' = 'pick') {
    if (!page || writing.current || beat < 4) return;
    // Picking a candidate is a decision point: get the keyboard out of the way
    // so the preview and its own confirm button are both on screen.
    if (editing) Keyboard.dismiss();
    const move = byRef.get(step.candidateRef);
    if (!move) {
      setError('这一步现在还不能做，请重新读档。');
      return;
    }
    // The row that is already open only ever closes. An expanded row is never
    // committed by touching its title again — not after switching to it from
    // another row, and never from a self-written candidate.
    if (open === step.candidateRef) {
      collapse();
      return;
    }
    const needsPreview = !!context || move.confirm || move.adjudication !== 'fixed';
    // While one row is expanded, another row only moves the preview — even if
    // it would normally run on a single tap.
    if (open || needsPreview) {
      const showFirstNote = !riskGuideSeenRef.current;
      if (showFirstNote) {
        riskGuideSeenRef.current = true;
        persistRiskGuideFlag();
      }
      setGuideNoteOpen(showFirstNote);
      armedAt.current = Date.now();
      openedVersion.current = page.version;
      setOpen(step.candidateRef);
      setOpenContext(context);
      setOpenKind(kind);
      reveal(step.candidateRef);
      return;
    }
    void commit(move);
  }

  /** Bring an expanded row and its own confirm button into view. */
  function fit(candidateRef: string) {
    const box = rowBox.current.get(candidateRef);
    if (!box || !viewport.current) return;
    // A row inside the editor block is laid out from that block, not from the
    // column, so its own y has to be lifted by the block's offset.
    const top = (flow ? dockY.current : 0) + columnY.current + (box.offsetRef?.current ?? 0) + box.y;
    const target = computeFitScrollY(top, box.height, viewport.current, scrollY.current);
    if (target != null) {
      ref.current?.scrollTo({ y: target, animated: !!scale });
    }
  }

  function reveal(candidateRef: string) {
    requestAnimationFrame(() => requestAnimationFrame(() => fit(candidateRef)));
  }

  function collapse() {
    setOpen(undefined);
    setOpenContext(undefined);
    setGuideNoteOpen(false);
  }

  function openJournal(tab: JournalTab, focus?: number) {
    lastTab.current = tab;
    setSub({ kind: 'journal', tab, focus });
    // The cache is only as fresh as the last read, so the review tab always
    // re-reads the committed history of this campaign and branch.
    if (tab === 'review') void loadHistory();
  }

  function loadHistory() {
    const token = ++historyToken.current;
    setHistoryBusy(true);
    void guarded('翻开记录…', async () => {
      const session = await createLocalSession();
      const next = await session.adventureHistory(at.campaignId, at.branchId);
      // A slower answer to an earlier read never overwrites a newer one.
      if (token !== historyToken.current) return;
      const points = await forkPoints(at);
      if (token !== historyToken.current) return;
      setBranches(points);
      setScenes(next);
    }).finally(() => {
      // A visit made while a read was in flight is served by a fresh read, so the
      // list can never be older than the story the player has already advanced.
      if (token !== historyToken.current) {
        void loadHistory();
        return;
      }
      setHistoryBusy(false);
    });
  }

  function fork(version: number) {
    if (!page || page.recoveryOnly || version < 0 || version >= page.version) return;
    void guarded('保留这份故事，另开一条路…', async () => {
      const session = await createLocalSession();
      await session.resumePostProcessing(at.branchId);
      const { branchId } = await session.rewind({
        campaignId: at.campaignId,
        sourceBranchId: at.branchId,
        atStateVersion: version,
        newBranchId: `quay-alt-${Date.now().toString(36)}`,
      });
      recordStartupEvent('quay_open', { resume: true });
      nav.replace('Play', { campaignId: at.campaignId, branchId, forked: true });
    });
  }

  function save() {
    void guarded('整理存档…', async () => {
      const session = await createLocalSession();
      await session.resumePostProcessing(at.branchId);
      const { json } = await exportCampaignSave(at.campaignId, at.branchId);
      const uri = await createExportFile(`wujin-${at.branchId}.shineword-save.json`);
      if (uri && !(await writeExportFile(uri, json))) throw new Error('写入未完成。请检查可用空间后重试。');
      setFeedback(uri ? '已导出这一局。' : '没有导出，进度仍保留在此机。');
    });
  }

  function replay() {
    if (!story?.identity) return;
    const alternate = story.identity.role === 'clerk' ? 'pilot' : 'clerk';
    recordStartupEvent('quay_open', { resume: false });
    void guarded('另起一场冒险…', async () => nav.replace('Play', await beginHarbor(alternate)));
  }

  const caption = [typeStyle(t, t.type.note), { color: t.accentOnBase }];
  const prose = [typeStyle(t, t.type.story), { color: t.text.primary }];
  const stake = [typeStyle(t, t.type.story), { color: t.accentOnBase }];
  const note = [typeStyle(t, t.type.note), { color: t.text.secondary }];
  const control = { disabled: !!busy, wrapLabel: true, style: { minHeight: 48 } };
  const scene = (
    story?.scene && KNOWN_SCENES.includes(story.scene as SceneId) ? story.scene : 'neutral'
  ) as SceneId;
  const ideas = useMemo(
    () => (editing && story && page ? phraseIdeas(story, page.steps, draft) : null),
    [editing, story, page, draft],
  );

  function row({
    step,
    move,
    context,
    kind,
    offsetRef,
  }: {
    step: Step;
    move?: MovePreview;
    context?: string;
    kind?: 'words' | 'pick';
    offsetRef?: { current: number };
  }) {
    // A candidate that came from words or from 手记 is always previewed first;
    // only an ordinary row of the story may run on a single tap.
    const mode = context ? 'preview' : modeFor({ step, move });
    const expanded = !!move && open === step.candidateRef;
    return (
      <View
        key={step.candidateRef}
        onLayout={(event) => {
          const box = event.nativeEvent.layout;
          const before = rowBox.current.get(step.candidateRef);
          rowBox.current.set(step.candidateRef, { ...box, offsetRef });
          // A row grows when its risk opens, and only that layout knows where the
          // confirm button really ends. Fitting here is what keeps it reachable.
          if (open === step.candidateRef && before?.height !== box.height) fit(step.candidateRef);
        }}
      >
        <ChoiceRow
          testID={`move-${step.methodId}`}
          title={step.title}
          cost={step.availability === 'available' ? step.tradeoffs : step.blockers?.join('；') || '还需准备'}
          mode={mode}
          order={featured.findIndex((f) => f.step === step) === 1 ? 1 : 0}
          badges={
            move
              ? [
                  ...(story?.remaining != null ? [story.remaining === 1 ? '最后一号' : '−1 号'] : []),
                  ...(move.check
                    ? [Math.round(move.check.probability * 100) + '%']
                    : move.confirm && move.adjudication === 'fixed'
                      ? ['稳拿']
                      : []),
                  ...(/失信|承诺|具结|担责/.test(step.tradeoffs) ? ['誓约'] : []),
                  ...(lastStep ? ['终局'] : []),
                ]
              : undefined
          }
          marker={move ? (context ? '先看代价' : markerFor(move)) : undefined}
          expanded={expanded}
          disabled={!!busy}
          onPress={() => choose(step, context, kind)}
        >
          {move ? (
            <InlinePreview
              probability={move.check?.probability}
              lines={previewLines(move, step, context, kind)}
              note={guideNoteOpen ? '收起不会用掉机会。' : undefined}
              confirmLabel={confirmLabel(move)}
              confirmTestID="harbor-confirm"
              collapseTestID="harbor-cancel"
              busy={!!busy}
              onCollapse={collapse}
              onConfirm={() => {
                if (Date.now() - armedAt.current < ARM_MS) return;
                if (!page || openedVersion.current !== page.version) {
                  collapse();
                  setError('情况变了，请再看一次现在的办法。');
                  return;
                }
                void commit(move);
              }}
            />
          ) : null}
        </ChoiceRow>
      </View>
    );
  }

  const epilogue = story?.epilogue ?? [];
  const headLines = epilogue.filter((item) => item.kind === 'promise' || item.kind === 'outcome');
  const detailLines = epilogue.filter((item) => item.kind !== 'promise' && item.kind !== 'outcome');
  const outcome = epilogue.find((item) => item.kind === 'outcome');
  const anchor =
    outcome?.decision != null &&
    !!page &&
    outcome.decision >= 1 &&
    outcome.decision <= page.version &&
    outcome.label
      ? { version: outcome.decision, label: outcome.label }
      : null;
  const alternate = story?.identity?.role === 'clerk' ? 'pilot' : 'clerk';
  const changes = previous?.changes ?? [];

  const column =
    page && story ? (
      <View
        testID="decision-column"
        style={{ padding: winH < 700 ? 8 : 12, gap: winH < 700 ? 6 : 8 }}
        onLayout={(event) => {
          columnY.current = event.nativeEvent.layout.y;
        }}
      >
        {editing ? (
          <View
            style={{ gap: t.space.md }}
            testID="quay-editor-block"
            onLayout={(event) => {
              editY.current = event.nativeEvent.layout.y;
            }}
          >
            {/* What the words would do sits above the field, so the
                        keyboard can never hide the only thing the player needs
                        to read while typing. */}
            {draft.trim() && ideas ? (
              <>
                <Text style={note}>你的原话：{draft.trim()}</Text>
                <Text style={note} accessibilityLiveRegion="polite">
                  {ideas.note}
                </Text>
                {ideas.moves.map((step) =>
                  row({
                    step,
                    move: byRef.get(step.candidateRef),
                    context: draft.trim(),
                    kind: 'words',
                    offsetRef: editY,
                  }),
                )}
              </>
            ) : null}
            <TextField
              tone="base"
              testID="quay-words"
              label="你想怎么做？"
              accessibilityLabel="你想怎么做"
              inputStyle={{ minHeight: 48 }}
              autoFocus
              value={draft}
              onChangeText={(value) => {
                setDraft(value);
                latestDraftRef.current = value;
                persistDraftValue(value);
                if (open) collapse();
              }}
              placeholder="用自己的话说出你的打算…"
              autoCorrect={false}
              maxLength={240}
              returnKeyType="done"
              disabled={!!busy}
              onSubmitEditing={() => Keyboard.dismiss()}
            />
            <Text style={note}>只在本机找当前可做的事。打字和按回车都不会花掉机会。</Text>
            <Button
              {...control}
              block
              variant="secondary"
              testID="quay-back"
              label="先不写了，回到眼前"
              onPress={() => {
                Keyboard.dismiss();
                setEditing(false);
                collapse();
              }}
            />
          </View>
        ) : (
          <>
            {shownFeatured.map(row)}
            {all ? others.map(row) : null}
            {!page.steps.length ? (
              <StatusBanner
                tone="error"
                message="暂时找不到能执行的办法。请打开手记回看，或回到冒险。不会消耗机会。"
              />
            ) : null}
            {fontScale >= 1.6 ? (
              <>
                {' '}
                {adventureFeatures.expression && story.identity ? (
                  <View style={styles.footerRow}>
                    {others.length ? (
                      <Button
                        {...control}
                        variant="secondary"
                        testID="quay-more"
                        selected={all}
                        label={all ? '收起其他办法' : `更多办法 · ${others.length}`}
                        onPress={() => showAll(!all)}
                        style={[control.style, styles.half]}
                      />
                    ) : null}
                    <Button
                      {...control}
                      variant="secondary"
                      testID="quay-phrase"
                      label={draft ? '改改我的想法' : '自己写'}
                      onPress={() => {
                        setEditing(true);
                        collapse();
                      }}
                      style={[control.style, styles.half]}
                    />
                  </View>
                ) : null}
              </>
            ) : null}
            {blockedRows.length ? (
              <>
                <Button
                  {...control}
                  block
                  variant="secondary"
                  testID="quay-blocked"
                  selected={blockedOpen}
                  label={blockedOpen ? '收起还缺什么' : `还缺什么 · ${blockedRows.length}`}
                  onPress={() => showBlocked(!blockedOpen)}
                />
                {blockedOpen ? blockedRows.map(row) : null}
              </>
            ) : null}
          </>
        )}
      </View>
    ) : null;
  const estHarborContentH = Math.max(
    240,
    Math.round(winH - insets.top - Math.max(insets.bottom, t.space.sm) - (flow ? t.space.sm : 0)),
  );
  const harborSpace = computeSpaceBudget({
    contentHeight: contentBoxH ?? estHarborContentH,
    windowHeight: winH,
    fontScale,
    expanded: !!open,
    editing,
    keyboardVisible,
    reviewing,
    measuredStageHeight: stageBoxH,
  });
  const compactStageNow = !flow && (harborSpace.compactStage || scrolled);

  const main = (
    <>
      {' '}
      <StoryTheater flow={flow} skip={beat < 4 ? () => { setBeat(4); reader.current?.scrollTo({ y: 0, animated: false }); } : undefined}>
        <ScrollView
          ref={reader}
          scrollEnabled={!flow}
          style={flow ? { flexGrow: 0, flexShrink: 0 } : undefined}
          scrollEventThrottle={32}
          onScroll={(e) => {
            const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
            const next = resolveHarborStageCollapsed({
              currentlyCollapsed: scrolledRef.current,
              contentOffsetY: contentOffset.y,
              contentHeight: contentSize.height,
              viewportHeight: layoutMeasurement.height,
              nowMs: Date.now(),
              guardUntilMs: scrollGuardUntil.current,
            });
            if (next !== scrolledRef.current) {
              scrolledRef.current = next;
              scrollGuardUntil.current = Date.now() + LAYOUT_RESIZE_COOLDOWN_MS;
              setScrolled(next);
            }
          }}
          contentContainerStyle={{
            paddingHorizontal: 14,
            paddingVertical: winH < 700 ? 8 : 14,
            gap: winH < 700 ? 8 : 10,
          }}
        >
          {!page && !error ? <Text style={caption}>正在靠岸…</Text> : null}
          {forkNote ? <StatusBanner tone="info" message="新路线已开始，原来的结局在「所有进度」里。" /> : null}
          {reviewing ? <TimelineReview rows={scenes ?? []} /> : null}
          {previous && !reviewing && !page?.recoveryOnly ? (
            <View style={{ gap: 8 }}>
              {previous.label ? <Echo text={previous.label} /> : null}
              {previous.dice && beat >= 1 ? (
                <DiceResult key={previous.turnId} dice={previous.dice} animate={beat === 1} />
              ) : null}
              {beat >= 2 ? (
                <Animated.View entering={beat === 2 && scale ? FadeIn.duration(300 * scale) : undefined}>
                  <Text style={prose} testID="quay-result">
                    {previous.text}
                  </Text>
                  {changes.length ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => openJournal('evidence')}
                      style={{ minHeight: 48, justifyContent: 'center' }}
                    >
                      <Text style={stake} testID="quay-changes">
                        ◇ {changes.join(' · ')}
                      </Text>
                    </Pressable>
                  ) : null}
                </Animated.View>
              ) : null}
            </View>
          ) : null}
          {story && page && beat >= 3 ? (
            story.end ? (
              <EndingView
                scene={scene}
                place="尾声"
                title={story.end.title}
                description={story.end.description}
                lines={headLines}
                details={detailLines}
                anchor={anchor}
                busy={!!busy}
                onReview={(version) => openJournal('review', version)}
                onFullHistory={() => openJournal('review')}
                onReplay={adventureFeatures.newRuns && story.identity ? replay : undefined}
                replayLabel={`换成${roles[alternate].name}再来`}
              />
            ) : page.recoveryOnly ? (
              <View style={{ gap: t.space.md }}>
                <Text style={prose}>
                  {page.resume?.highest
                    ? `上次已掷出 ${page.resume.highest} 点。接着讲，不会重掷。`
                    : '将接着原来的行动完成。'}
                </Text>
                {page.resume ? (
                  <Button
                    {...control}
                    block
                    testID="harbor-resume"
                    label="继续这一回合"
                    onPress={() => {
                      void commit();
                    }}
                  />
                ) : (
                  <StatusBanner tone="info" message="有一项待核对的操作。旧进度已保留，请先回到冒险。" />
                )}
              </View>
            ) : (
              <Animated.View
                entering={beat === 3 && scale ? FadeIn.duration(280 * scale) : undefined}
                style={{ gap: 8 }}
              >
                {story.line ? <Speech speaker={story.line.speaker} text={story.line.text} /> : null}
                <Text style={prose}>{story.opening}</Text>
                {!story.line && story.pressure ? <Text style={stake}>{story.pressure}</Text> : null}
                <Text
                  accessible
                  ref={heading}
                  accessibilityRole="header"
                  testID="quay-question"
                  style={[typeStyle(t, t.type.chapter), { color: t.text.primary }]}
                >
                  {story.objective}
                </Text>
                {page.version > 0 && !reviewing ? (
                  <Button
                    {...control}
                    variant="chip"
                    testID="review-earlier"
                    label="回看前文 ↑"
                    onPress={() => {
                      setReviewing(true);
                      loadHistory();
                    }}
                  />
                ) : null}
              </Animated.View>
            )
          ) : null}
          {error ? <StatusBanner tone="error" message={error} /> : null}
          {busy ? (
            <Text accessibilityLiveRegion="polite" style={caption}>
              {busy}
            </Text>
          ) : null}
          {feedback ? (
            <Text accessibilityLiveRegion="polite" style={caption}>
              {feedback}
            </Text>
          ) : null}
        </ScrollView>
      </StoryTheater>
      <View
        style={{ flexShrink: 0 }}
        onLayout={(e) => {
          dockY.current = e.nativeEvent.layout.y;
        }}
      >
        {page && story && !story.end && !page.recoveryOnly ? (
          <ThumbActionDock
            flow={flow}
            maxHeightOverride={harborSpace.dockMaxHeight}
            hidden={beat < 4}
            reviewing={reviewing}
            onReturn={() => {
              setReviewing(false);
              reader.current?.scrollTo({ y: 0, animated: false });
            }}
            editing={editing}
            expanded={!!open}
            rail={
              !editing && !open && fontScale < 1.6 ? (
                <>
                  {' '}
                  {adventureFeatures.expression && story.identity ? (
                    <View style={styles.footerRow}>
                      {others.length ? (
                        <Button
                          {...control}
                          variant="secondary"
                          testID="quay-more"
                          selected={all}
                          label={all ? '收起其他办法' : `更多办法 · ${others.length}`}
                          onPress={() => showAll(!all)}
                          style={[control.style, styles.half]}
                        />
                      ) : null}
                      <Button
                        {...control}
                        variant="secondary"
                        testID="quay-phrase"
                        label={draft ? '改改我的想法' : '自己写'}
                        onPress={() => {
                          setEditing(true);
                          collapse();
                        }}
                        style={[control.style, styles.half]}
                      />
                    </View>
                  ) : null}
                </>
              ) : null
            }
          >
            {flow ? (
              column
            ) : (
              <ScrollView
                ref={ref}
                keyboardShouldPersistTaps="handled"
                style={{ flexShrink: 1, minHeight: 0 }}
                testID="decision-scroll"
                onLayout={(event) => {
                  viewport.current = event.nativeEvent.layout.height;
                }}
                onScroll={(event) => {
                  scrollY.current = event.nativeEvent.contentOffset.y;
                }}
                scrollEventThrottle={32}
              >
                {column}
              </ScrollView>
            )}
          </ThumbActionDock>
        ) : null}
      </View>
    </>
  );
  if (getBuildV2UiMode() === 'classic') {
    const classicChoices = page && story && !story.end && !page.recoveryOnly ? column : null;
    return (
      <ScreenShell bottom>
        <View style={{ flex: 1, width: '100%', maxWidth: 560, alignSelf: 'center' }}>
          <StoryHeader
            location={story?.stage ?? '故事'}
            backTestID="harbor-home"
            onBack={home}
            onJournal={() => openJournal(lastTab.current)}
            onMore={() => setSub({ kind: 'more' })}
          />
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 14, gap: 12 }} keyboardShouldPersistTaps="handled">
            {story ? (
              <>
                {forkNote ? <StatusBanner tone="info" message="新路线已开始，原来的结局在「所有进度」里。" /> : null}
                {previous ? <Text style={prose}>{previous.text}</Text> : null}
                {story.line ? <Text style={prose}>{story.line.speaker}：{story.line.text}</Text> : null}
                <Text style={prose}>{story.opening}</Text>
                {story.end ? (
                  <EndingView
                    scene={scene} place="尾声" title={story.end.title} description={story.end.description}
                    lines={headLines} details={detailLines} anchor={anchor} busy={!!busy}
                    onReview={(v) => openJournal('review', v)} onFullHistory={() => openJournal('review')}
                    onReplay={adventureFeatures.newRuns && story.identity ? replay : undefined}
                    replayLabel={`换成${roles[alternate].name}再来`}
                  />
                ) : (
                  <Text style={[typeStyle(t, t.type.chapter), { color: t.text.primary }]}>{story.objective}</Text>
                )}
              </>
            ) : null}
            {error ? <StatusBanner tone="error" message={error} /> : null}
            {busy ? <Text style={caption}>{busy}</Text> : null}
            {!editing && !open && fontScale < 1.6 ? (
              <View style={styles.footerRow}>
                {others.length ? (
                  <Button {...control} variant="secondary" testID="quay-more" selected={all}
                    label={all ? '收起其他办法' : `更多办法 · ${others.length}`} onPress={() => showAll(!all)} style={[control.style, styles.half]} />
                ) : null}
                <Button {...control} variant="secondary" testID="quay-phrase" label={draft ? '改改我的想法' : '自己写'}
                  onPress={() => { setEditing(true); collapse(); }} style={[control.style, styles.half]} />
              </View>
            ) : null}
            {classicChoices}
          </ScrollView>
          {sub?.kind === 'journal' && page ? (
            <View style={[StyleSheet.absoluteFill, { backgroundColor: t.bg.base, paddingTop: insets.top }]} accessibilityViewIsModal>
              <JournalView
                page={page} tab={sub.tab}
                onTab={(tab) => { lastTab.current = tab; setSub({ kind: 'journal', tab }); if (tab === 'review') void loadHistory(); }}
                onClose={() => setSub(undefined)}
                onShowAll={() => setSub({ kind: 'journal', tab: 'review' })}
                onPickMove={(step, context) => { setSub(undefined); setEditing(false); setReviewing(false); showAll(true); choose(step, context); }}
                onFork={fork} canFork={!page.recoveryOnly && !busy} busy={!!busy}
                branches={branches} scenes={scenes} loading={historyBusy}
                focusVersion={sub.focus} onLoadHistory={loadHistory}
              />
            </View>
          ) : null}
          {sub?.kind === 'more' ? (
            <View style={[styles.overlay, { backgroundColor: t.bg.base, top: insets.top }]} accessibilityViewIsModal>
              <StoryHeader location="更多" onBack={() => setSub(undefined)} onJournal={() => setSub(undefined)} onMore={() => setSub(undefined)} hideActions />
              <ScrollView contentContainerStyle={{ padding: t.space.lg, gap: t.space.md }}>
                <Button {...control} block variant="secondary" testID="quay-cues" selected={cues}
                  label={cues ? '轻振与铃声：开' : '轻振与铃声：关'}
                  onPress={() => { void setResponse(!cues).then(() => setCues(!cues)).catch(() => setError('没能保存声音偏好。')); }} />
                <Button {...control} block variant="secondary" testID="harbor-export" label="导出存档" disabled={!!busy || !!page?.recoveryOnly} onPress={save} />
                <Button {...control} block variant="secondary" label="回到冒险" onPress={home} />
              </ScrollView>
            </View>
          ) : null}
        </View>
      </ScreenShell>
    );
  }

  return (
    <ScreenShell bottom>
      <View
        style={{ flex: 1, width: '100%', maxWidth: 560, alignSelf: 'center' }}
        onLayout={(e) => setContentBoxH(e.nativeEvent.layout.height)}
        // An overlay owns the screen while it is open: nothing under it may be
        // touched, and nothing under it may be reached by a screen reader.
        pointerEvents={sub ? 'none' : 'auto'}
        importantForAccessibility={sub ? 'no-hide-descendants' : 'auto'}
        accessibilityElementsHidden={!!sub}
      >
        <View
          onLayout={(e) => {
            const nextH = Math.round(e.nativeEvent.layout.height);
            if (stageBoxHRef.current === undefined || Math.abs(nextH - stageBoxHRef.current) >= 4) {
              stageBoxHRef.current = nextH;
              setStageBoxH(nextH);
            }
          }}
          style={flow ? undefined : { flexShrink: 0 }}
        >
        <DynamicStage
          scene={beat < 3 && oldScene.current ? oldScene.current : scene}
          compact={flow ? false : compactStageNow}
          paused={!!sub}
          header={
            <StoryHeader
              floating
              location={story?.stage ?? '故事'}
              backTestID="harbor-home"
              onBack={home}
              onJournal={() => openJournal(lastTab.current)}
              onMore={() => setSub({ kind: 'more' })}
            />
          }
          actor={story?.line?.speaker ?? story?.role}
          remaining={story?.remaining ?? undefined}
          count={story?.clues.length}
          status={story?.remaining != null ? '剩 ' + story.remaining + ' 号' : story?.end ? '尾声' : '目标'}
          onBag={() => openJournal('evidence')}
          onStatus={() => openJournal('goal')}
        />
        </View>
        {flow ? (
          <ScrollView
            ref={ref}
            keyboardShouldPersistTaps="handled"
            testID="decision-scroll"
            contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, t.space.lg) }}
            onLayout={(e) => {
              viewport.current = e.nativeEvent.layout.height;
            }}
            onScroll={(e) => {
              scrollY.current = e.nativeEvent.contentOffset.y;
            }}
            scrollEventThrottle={32}
          >
            {main}
          </ScrollView>
        ) : (
          main
        )}
      </View>

      {sub?.kind === 'journal' && page ? (
        <JournalSheet onClose={() => setSub(undefined)}>
          <JournalView
            page={page}
            tab={sub.tab}
            onTab={(tab) => {
              lastTab.current = tab;
              setSub({ kind: 'journal', tab });
              // Every visit to the review tab re-reads this campaign and branch.
              if (tab === 'review') void loadHistory();
            }}
            onClose={() => {
              setSub(undefined);
              if (open) reveal(open);
            }}
            onShowAll={() => setSub({ kind: 'journal', tab: 'review' })}
            onPickMove={(step, context) => {
              setSub(undefined);
              setEditing(false);
              setReviewing(false);
              showAll(true);
              if (open === step.candidateRef) {
                if (!riskGuideSeenRef.current) {
                  riskGuideSeenRef.current = true;
                  setGuideNoteOpen(true);
                  persistRiskGuideFlag();
                }
                armedAt.current = Date.now();
                openedVersion.current = page.version;
                setOpenKind('pick');
                setOpenContext(context);
                reveal(step.candidateRef);
              } else choose(step, context);
            }}
            onFork={fork}
            canFork={!page.recoveryOnly && !busy}
            busy={!!busy}
            branches={branches}
            scenes={scenes}
            loading={historyBusy}
            focusVersion={sub.focus}
            onLoadHistory={loadHistory}
          />
        </JournalSheet>
      ) : null}

      {sub?.kind === 'more' ? (
        <View style={[styles.overlay, { backgroundColor: t.bg.base, top: insets.top }]} accessibilityViewIsModal>
          <StoryHeader
            location="更多"
            onBack={() => setSub(undefined)}
            onJournal={() => setSub(undefined)}
            onMore={() => setSub(undefined)}
            hideActions
          />
          <ScrollView contentContainerStyle={{ padding: t.space.lg, gap: t.space.md }}>
            <Button
              {...control}
              block
              variant="secondary"
              testID="quay-cues"
              selected={cues}
              label={cues ? '轻振与铃声：开' : '轻振与铃声：关'}
              onPress={() => {
                void setResponse(!cues)
                  .then(() => setCues(!cues))
                  .catch(() => setError('没能保存声音偏好。'));
              }}
            />
            <Button
              {...control}
              block
              variant="secondary"
              testID="harbor-export"
              label="导出存档"
              disabled={!!busy || !!page?.recoveryOnly}
              onPress={save}
            />
            <Button {...control} block variant="secondary" label="回到冒险" onPress={home} />
            <Text style={note}>导出只在写入成功时提示完成。取消不会影响进度。</Text>
            {feedback ? (
              <Text accessibilityLiveRegion="polite" style={caption}>
                {feedback}
              </Text>
            ) : null}
            {error ? <StatusBanner tone="error" message={error} /> : null}
          </ScrollView>
        </View>
      ) : null}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  footerRow: { flexDirection: 'row', gap: 12 },
  half: { flex: 1 },
  overlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
});
