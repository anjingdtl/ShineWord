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
import { BackHandler, Keyboard, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { MovePreview } from '../../../../../src/application/campaign/decisionProjection';
import { phraseIdeas } from '../../../../../src/application/campaign/adventureIdeas';
import { recordStartupEvent } from '../../../../../src/application/observability/startupTrace';
import { adventureFeatures, beginHarbor, readAdventure, roles, type Coordinates } from '../../../adventure';
import { createLocalSession, exportCampaignSave, holdAuthoredOutbox, requestAuthoredOutbox } from '../../../runtime';
import { createExportFile, writeExportFile } from '../../../fileBridge';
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
import { SceneArt, type SceneId } from '../story/SceneArt';
import { StoryHeader } from '../story/StoryHeader';
import type { Page, Scenes, Step } from '../story/types';
import { readResponse, reportPage, setResponse } from './QuayResponse';
import { useReadingAnchor } from './useReadingAnchor';

type Sub = { kind: 'journal'; tab: JournalTab; focus?: number } | { kind: 'more' };

const KNOWN_SCENES: readonly SceneId[] = [
  'ticket', 'counter', 'errand', 'depart', 'ending-two', 'ending-alone', 'ending-stay', 'neutral',
];
/** A commit button must never appear under the tap that opened it. */
const ARM_MS = 260;

export function HarborScreen({ at, forked }: { at: Coordinates; forked?: boolean }) {
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { theme: t } = useTheme();
  const insets = useSafeAreaInsets();
  const { height: winH, fontScale } = useWindowDimensions();
  const ref = useRef<ScrollView>(null);
  const { title: heading, read } = useReadingAnchor();
  const writing = useRef(false);
  const armedAt = useRef(0);
  const started = useRef<number | undefined>(undefined);
  const announced = useRef(-1);
  const [page, setPage] = useState<Page>();
  const [open, setOpen] = useState<string>();
  const [openContext, setOpenContext] = useState<string>();
  const [sub, setSub] = useState<Sub>();
  const [scenes, setScenes] = useState<Scenes>();
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState(false);
  const [all, showAll] = useState(false);
  const [blockedOpen, showBlocked] = useState(false);
  const [cues, setCues] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  /** A fresh fork says so once, so the new line is never mistaken for the old. */
  const [forkNote, setForkNote] = useState(forked === true);
  const story = page?.story;
  const previous = page?.previous;
  const home = () => nav.popTo('Tabs', { screen: 'Campaigns' });

  const live = useRef({ editing, open, sub });
  live.current = { editing, open, sub };

  useEffect(() => {
    let alive = true;
    readResponse().then(on => { if (alive) setCues(on); }).catch(() => undefined);
    readAdventure(at).then(next => {
      if (!alive) return;
      setPage(next);
      if (next.version > 0 && !next.recoveryOnly) requestAuthoredOutbox();
    }).catch(e => { if (alive) setError(e instanceof Error ? e.message : '未能读档。'); });
    return () => { alive = false; };
  }, [at]);

  // A new committed version anchors on its first new result; a re-read at the
  // same version (after a failure) leaves the reader where they were.
  useEffect(() => {
    if (!page || busy) return;
    const frame = requestAnimationFrame(() => {
      if (announced.current === page.version) return;
      announced.current = page.version;
      ref.current?.scrollTo({ y: 0, animated: false });
      read(false);
      reportPage(page, started.current, cues);
      started.current = undefined;
    });
    return () => cancelAnimationFrame(frame);
  }, [page, busy, cues, read]);

  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      if (writing.current) return true;
      const now = live.current;
      if (now.editing) { setEditing(false); return true; }
      if (now.open) { setOpen(undefined); setOpenContext(undefined); return true; }
      if (now.sub) { setSub(undefined); return true; }
      return false;
    });
    return () => listener.remove();
  }, []);

  async function guarded(label: string, operation: () => Promise<void>) {
    if (writing.current) return;
    writing.current = true;
    const release = holdAuthoredOutbox();
    setBusy(label); setFeedback(''); setError('');
    try {
      await operation();
    } catch (e) {
      if (started.current != null) recordStartupEvent('quay_error', { elapsedMs: Math.round(Date.now() - started.current) });
      started.current = undefined;
      setOpen(undefined); setOpenContext(undefined);
      const next = await readAdventure(at).catch(() => undefined);
      setPage(next);
      const raw = e instanceof Error ? e.message : '';
      setError(raw.includes('局面已变化') ? '情况变了，请再看一次现在的办法。'
        : raw || '暂时无法继续。进度仍在，请重新读档。');
    } finally {
      writing.current = false; setBusy('');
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
        const fresh = await session.previewMove({ ...at, candidateRef: move.step.candidateRef, stateVersion: page.version });
        if (fresh.adjudication !== 'fixed') throw new Error('这一步现在还不能做，请换一个办法。');
        await session.playTurn({ ...at, intent: fresh.step.firstStepIntent, guidanceChoice: fresh.choice });
      }
      const next = await readAdventure(at);
      setOpen(undefined); setOpenContext(undefined); setSub(undefined);
      showAll(false); showBlocked(false); setEditing(false); setDraft(''); setForkNote(false);
      setPage(next);
    });
  }

  const previews = page?.previews ?? [];
  const byRef = useMemo(() => new Map(previews.map(move => [move.step.candidateRef, move])), [previews]);
  const rows = (page?.steps ?? []).map(step => ({ step, move: byRef.get(step.candidateRef) }));
  const executable = rows.filter(row => row.step.availability === 'available' && row.move);
  const featured = (page?.featuredRefs ?? [])
    .map(ref_ => executable.find(row => row.step.candidateRef === ref_))
    .filter((row): row is { step: Step; move: MovePreview } => !!row);
  const others = executable.filter(row => !featured.includes(row as never));
  const blockedRows = rows.filter(row => row.step.availability !== 'available');
  const lastStep = !!story && !!page && page.version === story.total - 1;

  function modeFor(row: { step: Step; move?: MovePreview }): ChoiceMode {
    if (row.step.availability !== 'available' || !row.move || row.move.adjudication === 'prepare') return 'blocked';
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

  function previewLines(move: MovePreview): PreviewLine[] {
    const lines: PreviewLine[] = [];
    if (openContext) lines.push({ text: `你的原话：${openContext}` });
    if (move.adjudication !== 'fixed') {
      lines.push({ text: move.price, tone: 'accent' });
      return lines;
    }
    if (move.check) {
      lines.push({ text: `成功机会 ${Math.round(move.check.probability * 100)}%`, tone: 'accent' });
      lines.push({ text: `掷 ${move.check.diceCount} 枚 ${move.check.dieSides} 面骰，取最高。达到 ${move.check.difficulty} 点就成功。` });
    }
    if (story?.remaining != null) {
      lines.push({
        text: story.remaining === 1 ? '这是最后一个号，用掉就没有了。' : `用掉 1 个号，之后还剩 ${story.remaining - 1} 个。`,
        tone: move.check ? 'normal' : 'accent',
      });
    }
    if (lastStep) lines.push({ text: '这是最后一次决定，做完故事就落幕。', tone: 'accent' });
    if (openContext) lines.push({ text: '只做上面这一件。不同于你的想法，就再改一改。' });
    return lines;
  }

  function confirmLabel(move: MovePreview): string {
    if (move.check) return story?.remaining != null ? '用一个号，掷骰' : '掷骰';
    if (story?.remaining === 1) return '用最后一个号';
    return '就这么做';
  }

  function choose(step: Step, context?: string) {
    if (!page || writing.current) return;
    // Picking a candidate is a decision point: get the keyboard out of the way
    // so the preview and its own confirm button are both on screen.
    if (editing) Keyboard.dismiss();
    const move = byRef.get(step.candidateRef);
    if (!move) { setError('这一步现在还不能做，请重新读档。'); return; }
    const needsPreview = !!context || move.confirm || move.adjudication !== 'fixed';
    // While one row is expanded, another row only moves the preview — even if
    // it would normally run on a single tap.
    if (open && open !== step.candidateRef) {
      armedAt.current = Date.now();
      setOpen(step.candidateRef); setOpenContext(context);
      return;
    }
    if (needsPreview) {
      armedAt.current = Date.now();
      setOpen(step.candidateRef); setOpenContext(context);
      return;
    }
    void commit(move);
  }

  function collapse() {
    setOpen(undefined); setOpenContext(undefined);
  }

  function openJournal(tab: JournalTab, focus?: number) {
    setSub({ kind: 'journal', tab, focus });
    if (tab === 'review' && !scenes) void loadHistory();
  }

  function loadHistory() {
    void guarded('翻开记录…', async () => {
      const session = await createLocalSession();
      setScenes(await session.adventureHistory(at.campaignId, at.branchId));
    });
  }

  function fork(version: number) {
    if (!page || page.recoveryOnly || version < 0 || version >= page.version) return;
    void guarded('保留这份故事，另开一条路…', async () => {
      const session = await createLocalSession();
      await session.resumePostProcessing(at.branchId);
      const { branchId } = await session.rewind({
        campaignId: at.campaignId, sourceBranchId: at.branchId,
        atStateVersion: version, newBranchId: `quay-alt-${Date.now().toString(36)}`,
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
      if (uri && !await writeExportFile(uri, json)) throw new Error('写入未完成。请检查可用空间后重试。');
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
  const scene = (story?.scene && KNOWN_SCENES.includes(story.scene as SceneId) ? story.scene : 'neutral') as SceneId;
  const compact = fontScale >= 1.6 || winH < 620;
  const artHeight = compact ? 96 : story?.end ? 220 : Math.max(120, Math.min(168, Math.round(winH * 0.22)));
  const ideas = useMemo(
    () => (editing && story && page ? phraseIdeas(story, page.steps, draft) : null),
    [editing, story, page, draft],
  );

  function row({ step, move }: { step: Step; move?: MovePreview }) {
    const mode = modeFor({ step, move });
    const expanded = !!move && open === step.candidateRef;
    return (
      <ChoiceRow
        key={step.candidateRef}
        testID={`move-${step.methodId}`}
        title={step.title}
        cost={step.availability === 'available' ? step.tradeoffs : step.blockers?.join('；') || '还需准备'}
        mode={mode}
        marker={move ? markerFor(move) : undefined}
        expanded={expanded}
        disabled={!!busy}
        onPress={() => choose(step)}>
        {move ? (
          <InlinePreview
            lines={previewLines(move)}
            note="收起不会用掉机会。"
            confirmLabel={confirmLabel(move)}
            confirmTestID="harbor-confirm"
            collapseTestID="harbor-cancel"
            busy={!!busy}
            onCollapse={collapse}
            onConfirm={() => {
              if (Date.now() - armedAt.current < ARM_MS) return;
              void commit(move);
            }}
          />
        ) : null}
      </ChoiceRow>
    );
  }

  const epilogue = story?.epilogue ?? [];
  const headLines = epilogue.filter(item => item.kind === 'promise' || item.kind === 'outcome');
  const detailLines = epilogue.filter(item => item.kind !== 'promise' && item.kind !== 'outcome');
  const outcome = epilogue.find(item => item.kind === 'outcome');
  const anchor = outcome?.decision != null && !!page && outcome.decision >= 1 && outcome.decision <= page.version && outcome.label
    ? { version: outcome.decision, label: outcome.label }
    : null;
  const alternate = story?.identity?.role === 'clerk' ? 'pilot' : 'clerk';
  const changes = previous?.changes ?? [];

  return (
    <ScreenShell bottom>
      <StoryHeader
        location={story?.stage ?? '故事'}
        backTestID="harbor-home"
        onBack={home}
        onJournal={() => openJournal('people')}
        onMore={() => setSub({ kind: 'more' })}
      />
      <ScrollView
        ref={ref}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: t.space.xl, gap: t.space.md }}>
        <SceneArt scene={story?.end ? undefined : scene} height={artHeight} testID="story-art" />
        <View style={{ paddingHorizontal: t.space.lg, gap: t.space.md }}>
          {!page && !error ? <Text style={caption}>正在靠岸…</Text> : null}
          {forkNote ? (
            <StatusBanner tone="info" message="新路线已开始，原来的结局在「所有进度」里。" />
          ) : null}
          {page && story ? (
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
                onReview={version => openJournal('review', version)}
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
                  <Button {...control} block testID="harbor-resume" label="继续这一回合" onPress={() => { void commit(); }} />
                ) : (
                  <StatusBanner tone="info" message="有一项待核对的操作。旧进度已保留，请先回到冒险。" />
                )}
              </View>
            ) : (
              <>
                {previous ? (
                  <View style={{ gap: t.space.sm }}>
                    <Text style={prose} testID="quay-result">{previous.text}</Text>
                    {previous.dice ? <DiceResult dice={previous.dice} /> : null}
                    {/* Every recorded change is shown: the engine already caps
                        this at two, and hiding the second one buried the
                        evidence that decides the next move. */}
                    {changes.length ? <Text style={stake} testID="quay-changes">{changes.join(' · ')}</Text> : null}
                  </View>
                ) : null}

                {story.remaining != null ? (
                  <Text style={caption} testID="quay-remaining">还可办 {story.remaining} 件</Text>
                ) : null}
                {story.line ? (
                  <View style={{ gap: t.space.xs }}>
                    <Text style={caption}>{story.line.speaker}</Text>
                    <Text style={[typeStyle(t, t.type.speech), { color: t.text.primary }]}>{story.line.text}</Text>
                  </View>
                ) : null}
                <Text style={prose}>{story.opening}</Text>
                {story.line ? null : story.pressure ? <Text style={stake}>{story.pressure}</Text> : null}
                <Text
                  accessible
                  ref={heading}
                  accessibilityRole="header"
                  testID="quay-question"
                  style={[typeStyle(t, t.type.chapter), { color: t.text.primary }]}>
                  {story.objective}
                </Text>

                {error ? <StatusBanner tone="error" message={error} /> : null}
                {busy ? <Text accessibilityLiveRegion="polite" style={caption}>{busy}</Text> : null}
                {feedback ? <Text accessibilityLiveRegion="polite" style={caption}>{feedback}</Text> : null}

                {editing ? (
                  <View style={{ gap: t.space.md }}>
                    {/* What the words would do sits above the field, so the
                        keyboard can never hide the only thing the player needs
                        to read while typing. */}
                    {draft.trim() && ideas ? (
                      <>
                        <Text style={note}>你的原话：{draft.trim()}</Text>
                        <Text style={note} accessibilityLiveRegion="polite">{ideas.note}</Text>
                        {ideas.moves.map(step => row({ step, move: byRef.get(step.candidateRef) }))}
                      </>
                    ) : null}
                    <TextField
                      tone="base"
                      testID="quay-words"
                      label="你想怎么做？"
                      accessibilityLabel="你想怎么做"
                      inputStyle={{ minHeight: 48 }}
                      value={draft}
                      onChangeText={setDraft}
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
                      onPress={() => { Keyboard.dismiss(); setEditing(false); collapse(); }}
                    />
                  </View>
                ) : (
                  <>
                    {featured.map(row)}
                    {all ? others.map(row) : null}
                    {!page.steps.length ? (
                      <StatusBanner tone="error" message="暂时找不到能执行的办法。请打开手记回看，或回到冒险。不会消耗机会。" />
                    ) : null}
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
                          onPress={() => { setEditing(true); collapse(); }}
                          style={[control.style, styles.half]}
                        />
                      </View>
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
              </>
            )
          ) : null}
          {error && !story ? <StatusBanner tone="error" message={error} /> : null}
        </View>
      </ScrollView>

      {sub?.kind === 'journal' && page ? (
        <View style={[styles.overlay, { backgroundColor: t.bg.base, top: insets.top }]}>
          <JournalView
            page={page}
            tab={sub.tab}
            onTab={tab => setSub({ kind: 'journal', tab })}
            onClose={() => setSub(undefined)}
            onPickMove={(step, context) => {
              setSub(undefined);
              choose(step, context);
            }}
            onFork={fork}
            canFork={!page.recoveryOnly && !busy}
            busy={!!busy}
            scenes={scenes}
            focusVersion={sub.focus}
            onLoadHistory={loadHistory}
          />
        </View>
      ) : null}

      {sub?.kind === 'more' ? (
        <View style={[styles.overlay, { backgroundColor: t.bg.base, top: insets.top }]}>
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
                void setResponse(!cues).then(() => setCues(!cues)).catch(() => setError('没能保存声音偏好。'));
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
            {feedback ? <Text accessibilityLiveRegion="polite" style={caption}>{feedback}</Text> : null}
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
