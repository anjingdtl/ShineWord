'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createHarness } = require('./helpers/r3UiHarness.cjs');
const isExpanded = node => !!(node && (node.props.accessibilityState?.expanded ?? node.props.expanded));

function setupPlayHarness(opts = {}) {
  const h = createHarness({ performanceScale: opts.performanceScale ?? 0 });
  h.stub('features/play/CampaignProgressCard.tsx', {
    CampaignProgressCard: props => h.jsx('CampaignProgressCard', props),
    useCampaignProgress: () => null,
  });
  h.stub('features/play/NarrativeFeed.tsx', { NarrativeFeed: props => h.jsx('NarrativeFeed', props) });
  h.stub('features/play/encounter/EncounterHud.tsx', { EncounterHud: props => h.jsx('EncounterHud', props) });
  h.stub('features/play/encounter/CombatActions.tsx', { CombatActions: props => h.jsx('CombatActions', props) });
  h.stub('features/play/panels/GameInfoPanel.tsx', { GameInfoPanel: props => h.jsx('GameInfoPanel', props) });
  h.stub('theme/ThemeContext.tsx', {
    useTheme: () => ({
      theme: h.THEMES.ink, themeId: 'ink', globalThemeId: 'ink', themeIdForWorld: () => 'ink',
      themeForWorld: () => h.THEMES.ink,
    }),
    ThemeScope: props => h.jsx(h.React.Fragment, { children: props.children }),
    ScanlineOverlay: () => null,
    THEMES: h.THEMES,
  });

  const calls = [];
  const controller = {
    campaignId: 'camp-r3',
    branchId: 'branch-r3',
    turns: [],
    intent: '',
    busy: false,
    error: null,
    notice: null,
    recovery: null,
    encounter: null,
    pendingBeat: null,
    hits: [],
    guidance: {
      decisionPoint: { stateVersion: 1, branchId: 'branch-r3' },
      steps: [
        { candidateRef: 'a', methodId: 'inspect', availability: 'available', title: '查票根', firstStepIntent: '核对渡口票根', tradeoffs: '耗用一个号' },
        { candidateRef: 'b', methodId: 'profession', availability: 'available', title: '具结调底账', firstStepIntent: '具结调底账', tradeoffs: '耗用一个号' },
      ],
    },
    decision: null,
    projection: { campaignStatus: 'active', stateVersion: 1, worldId: 'demo', quests: [], party: [{ actorId: 'p2', name: '同伴甲' }], discoveries: [] },
    sceneEncounterOptions: [{ sceneName: '巷口', sceneEntryId: 'demo-zone' }],
    submit: value => { calls.push(['submit', value]); return Promise.resolve(); },
    beginSceneEncounter: value => { calls.push(['beginSceneEncounter', value]); return Promise.resolve(); },
    submitGuidanceStep: step => { calls.push(['submitGuidanceStep', step.candidateRef]); },
    onChangeIntent: v => { controller.intent = v; },
    setIntent: v => { controller.intent = v; },
    setError: () => {},
    setNotice: () => {},
    openInfoCalls: [],
    lockTarget: () => {},
    combat: { target: null, movementOptions: [], dashZones: [], joinable: [], disabledAlly: null, requestId: () => 'req-1' },
    refresh: async () => {},
    checkAttackTarget: async () => ({ allowed: true }),
    encounterCall: async () => {},
    partyCall: async () => {},
    rest: async () => {},
    rewind: async () => null,
    exportSave: async () => {},
    previewReplanReplay: async () => ({}),
    confirmReplanReplay: async () => {},
  };
  h.stub('features/play/hooks/usePlayController.ts', { usePlayController: () => controller });

  // Stub theme/index too so ChoiceList resolves the same theme hook.
  h.stub('theme/index.ts', {
    useTheme: () => ({
      theme: h.THEMES.ink, themeId: 'ink', globalThemeId: 'ink', themeIdForWorld: () => 'ink',
      themeForWorld: () => h.THEMES.ink,
    }),
    THEMES: h.THEMES,
  });

  const { PlayScreen } = h.load(path.join(h.UI, 'screens/PlayScreen.tsx'));
  const render = () => h.collect(h.renderFn(PlayScreen, {}, 'rootPlay'));
  return { h, calls, controller, render };
}

test('R3-A preview open -> observe / talk-companions / conflict only switches preview, never commits', () => {
  const { h, calls, render } = setupPlayHarness();

  // 1) guidance -> observe -> switch, tap again collapse, re-open: zero controller calls.
  h.press(render(), 'guidance-step-a');
  let nodes = render();
  assert.ok(isExpanded(h.findByTestID(nodes, 'guidance-step-a')));
  assert.equal(calls.length, 0);

  h.press(render(), 'story-choice-observe');
  nodes = render();
  assert.equal(calls.length, 0, 'switching to observe produced zero controller calls');
  assert.equal(isExpanded(h.findByTestID(nodes, 'guidance-step-a')), false, 'old guidance preview closed');
  assert.equal(isExpanded(h.findByTestID(nodes, 'story-choice-observe')), true, 'observe preview now open');

  h.press(render(), 'story-choice-observe');
  nodes = render();
  assert.equal(calls.length, 0);
  assert.equal(isExpanded(h.findByTestID(nodes, 'story-choice-observe')), false, 'tapping open title collapses only');

  // 2) guidance -> talk-companions -> confirm before 260ms refused, after 260ms exactly once.
  h.press(render(), 'guidance-step-a');
  h.press(render(), 'story-choice-talk-companions');
  nodes = render();
  assert.equal(isExpanded(h.findByTestID(nodes, 'story-choice-talk-companions')), true);
  assert.equal(calls.length, 0);

  const talkConfirmId = 'choice-confirm-talk-companions';
  const early = h.findByTestID(nodes, talkConfirmId);
  assert.ok(early, 'talk-companions inline confirm rendered');
  early.props.onPress();
  assert.equal(calls.length, 0, 'confirm inside 260ms refused');

  h.advance(300);
  h.findByTestID(render(), talkConfirmId).props.onPress();
  // Even if stale node retained by caller, repeated presses cannot double-commit.
  early.props.onPress();
  assert.deepEqual(calls, [['submit', '和同伴聊聊眼下的处境']], 'exactly one submit after 260ms');
  assert.equal(h.findByTestID(render(), talkConfirmId), undefined, 'preview closed after confirm');

  // 3) guidance -> enter-scene-conflict switches preview, confirm calls beginSceneEncounter once.
  calls.length = 0;
  h.press(render(), 'guidance-step-a');
  h.press(render(), 'story-choice-enter-scene-conflict');
  nodes = render();
  assert.equal(calls.length, 0, 'tapping enter-scene-conflict while preview open never starts battle');
  assert.equal(isExpanded(h.findByTestID(nodes, 'story-choice-enter-scene-conflict')), true);
  h.advance(300);
  h.findByTestID(render(), 'choice-confirm-enter-scene-conflict').props.onPress();
  assert.deepEqual(calls, [['beginSceneEncounter', 'demo-zone']]);
});

test('R3-A guidance-to-guidance switch, collapse button, back button never commit; no-preview enter-conflict previews first', () => {
  const { h, calls, render } = setupPlayHarness();
  h.press(render(), 'guidance-step-a');
  h.press(render(), 'guidance-step-b');
  let nodes = render();
  assert.equal(isExpanded(h.findByTestID(nodes, 'guidance-step-b')), true);
  assert.equal(isExpanded(h.findByTestID(nodes, 'guidance-step-a')), false);
  assert.equal(calls.length, 0);

  // Explicit collapse button -> 0 calls.
  h.press(nodes, 'guidance-collapse');
  assert.equal(h.findByTestID(render(), 'harbor-confirm'), undefined);
  assert.equal(h.findByTestID(render(), 'guidance-submit-b'), undefined);
  assert.equal(calls.length, 0);

  // Hardware back with open preview -> collapses, 0 calls, handler consumes back.
  h.press(render(), 'guidance-step-a');
  render();
  assert.equal(h.pressHardwareBack(), true);
  assert.equal(h.findByTestID(render(), 'guidance-submit-a'), undefined);
  assert.equal(calls.length, 0);

  // Editor back keeps draft text and never submits.
  h.press(render(), 'play-write');
  assert.ok(h.findByTestID(render(), 'play-composer'));
  render();
  assert.equal(h.pressHardwareBack(), true);
  assert.equal(h.findByTestID(render(), 'play-composer'), undefined);
  assert.equal(calls.length, 0);

  // No preview open: conflict row still previews first instead of instant battle.
  h.press(render(), 'story-choice-enter-scene-conflict');
  assert.equal(calls.length, 0);
  assert.equal(isExpanded(h.findByTestID(render(), 'story-choice-enter-scene-conflict')), true);
});

test('R3-A state version change invalidates open preview and stale confirm closure cannot commit', () => {
  const { h, calls, controller, render } = setupPlayHarness();
  h.press(render(), 'guidance-step-a');
  const staleConfirm = h.findByTestID(render(), 'guidance-submit-a');
  assert.ok(staleConfirm);

  controller.projection = { ...controller.projection, stateVersion: 2 };
  controller.guidance = { ...controller.guidance, decisionPoint: { stateVersion: 2, branchId: controller.branchId } };
  render();
  assert.equal(h.findByTestID(render(), 'guidance-submit-a'), undefined, 'version change collapses preview');
  staleConfirm.props.onPress();
  assert.equal(calls.length, 0, 'stale confirm closure from old stateVersion cannot commit');
});

test('R3-A InlinePreview enforces 260ms itself, single long-press path, cancel without submit, busy block', () => {
  const h = createHarness();
  const { InlinePreview } = h.load(path.join(h.UI, 'features/story/ChoiceList.tsx'));
  let confirms = 0;
  let collapses = 0;
  const props = {
    lines: [{ text: '代价说明' }], confirmLabel: '拍板', onConfirm: () => { confirms += 1; },
    onCollapse: () => { collapses += 1; }, busy: false,
  };
  const nodes = () => h.collect(h.renderFn(InlinePreview, props, 'inlineTest'));
  const btn = () => h.findByTestID(nodes(), 'preview-confirm');
  const rowOf = fn => btn(); // Button host Pressable carries testID

  btn().props.onPress(); // immediately at t=0
  assert.equal(confirms, 0, 'InlinePreview internal 260ms guard');

  h.advance(100);
  btn().props.onPress();
  assert.equal(confirms, 0, '100ms still inside double-tap window');

  h.advance(200); // 300ms total
  btn().props.onPress();
  btn().props.onPress(); // rapid second tap on retained node
  assert.equal(confirms, 1, 'single tap after 260ms fires once even on rapid double invocation');

  // Fresh mount: long press fires once, subsequent onPress on release must not double-fire.
  h.clearHooks();
  const n2 = () => h.collect(h.renderFn(InlinePreview, props, 'inlineLp'));
  n2().find(n => n.props.testID === 'preview-confirm').props.onPressIn?.();
  n2().find(n => n.props.testID === 'preview-confirm').props.onLongPress?.();
  n2().find(n => n.props.testID === 'preview-confirm').props.onPressOut?.();
  n2().find(n => n.props.testID === 'preview-confirm').props.onPress?.();
  assert.equal(confirms, 2, 'long press path triggers confirm exactly once');

  // Cancelled long press (pressIn -> pressOut without longPress/press) never submits.
  h.clearHooks();
  const n3 = () => h.collect(h.renderFn(InlinePreview, props, 'inlineCancel'));
  n3().find(n => n.props.testID === 'preview-confirm').props.onPressIn?.();
  n3().find(n => n.props.testID === 'preview-confirm').props.onPressOut?.();
  assert.equal(confirms, 2);

  // Busy blocks confirm.
  h.clearHooks();
  const propsBusy = { ...props, busy: true };
  h.advance(500);
  const b4 = h.collect(h.renderFn(InlinePreview, propsBusy, 'inlineBusy')).find(n => n.props.testID === 'preview-confirm');
  assert.equal(b4.props.disabled, true);
});

test('R3-D1 StoryTheater supports blank-area tap to skip via story-theater wrapper', () => {
  const h = createHarness();
  const { StoryTheater } = h.load(path.join(h.UI, 'features/story/StoryTheater.tsx'));
  let skipped = 0;
  const tree = StoryTheater({
    skip: () => { skipped += 1; },
    children: h.jsx('Text', { children: '正文' }),
  });
  const nodes = h.collect(tree);
  const wrapper = h.findByTestID(nodes, 'story-theater');
  assert.ok(wrapper, 'story theater wrapper carries testID story-theater');
  wrapper.props.onPress();
  assert.equal(skipped, 1);
  assert.ok(h.findByTestID(nodes, 'skip-beat'), 'explicit skip button preserved for a11y');
});

test('R3-D1 PlayScreen skip works from planning beat and survives late narrative_delta/commit without restarting', () => {
  const { h, controller, render } = setupPlayHarness({ performanceScale: 1 });
  const roll = { diceCount: 2, dieSides: 6, rolls: [5, 3], highest: 5, difficulty: 4, margin: 1, grade: 'success', reused: false };

  // Beat 1: planning (落子) — skip must already be available before dice exist.
  controller.pendingBeat = { intent: '核对票根', stage: 'planning' };
  controller.busy = true;
  render();
  assert.ok(h.findByTestID(render(), 'skip-beat'), 'skip available during planning/落子 beat');

  // Advance to dice beat, then skip via blank area.
  controller.pendingBeat = { intent: '核对票根', stage: 'roll_committed', roll };
  render();
  const wrapper = h.findByTestID(render(), 'story-theater');
  assert.ok(wrapper, 'theater wrapper present on PlayScreen');
  wrapper.props.onPress();

  // Late narrative deltas arrive after skip.
  controller.pendingBeat = { intent: '核对票根', stage: 'narrative_delta', roll, text: '你查到了票根。' };
  render();
  let feed = h.findByTestID(render(), 'NarrativeFeed') ?? render().find(n => n.type === 'NarrativeFeed');
  assert.ok(feed, 'NarrativeFeed rendered');
  assert.equal(feed.props.skipReveal, true, 'skip stays active during late narrative_delta');

  // Turn commits -> freshTurnId must NOT start a new reveal animation for skipped turn.
  controller.pendingBeat = null;
  controller.busy = false;
  controller.turns = [{ turnId: 'turn-1', text: '你查到了票根。', grade: 'success', stateVersion: 2 }];
  render();
  feed = render().find(n => n.type === 'NarrativeFeed');
  assert.equal(feed.props.freshTurnId, null, 'skipped turn does not get freshTurnId reveal');
  assert.equal(feed.props.skipReveal, true, 'skipReveal remains true for committed skipped turn');
  assert.equal(h.findByTestID(render(), 'skip-beat'), undefined, 'no lingering skip button after settled skipped turn');

  // A new turn starts -> skip state resets for the new performance.
  controller.pendingBeat = { intent: '下一步行动', stage: 'planning' };
  controller.busy = true;
  render();
  feed = render().find(n => n.type === 'NarrativeFeed');
  assert.equal(feed.props.skipReveal, false, 'next turn starts unskipped');
  assert.ok(h.findByTestID(render(), 'skip-beat'), 'skip available again on next turn');
});

test('R3-D2 generic risk note shows only on first preview, never repeated on later previews', async () => {
  const h = createHarness();
  h.stubAbs(path.join(h.ROOT, 'mobile/src/adventure.ts'), {
    adventureFeatures: { newRuns: true, expression: true },
    beginHarbor: async () => ({ campaignId: 'c', branchId: 'b' }),
    forkPoints: async () => [],
    readAdventure: async () => harborPage(),
    roles: { clerk: { name: '账房' }, pilot: { name: '渡工' } },
  });
  h.stubAbs(path.join(h.ROOT, 'mobile/src/runtime.ts'), {
    createLocalSession: async () => ({
      previewMove: async ({ candidateRef }) => harborPage().previews.find(p => p.step.candidateRef === candidateRef),
      playTurn: async () => {},
      adventureHistory: async () => [],
    }),
    holdAuthoredOutbox: () => () => {},
    requestAuthoredOutbox: () => {},
    exportCampaignSave: async () => ({ json: '{}' }),
  });
  h.stubAbs(path.join(h.ROOT, 'mobile/src/fileBridge.ts'), { createExportFile: async () => null, writeExportFile: async () => true });

  const { HarborScreen } = h.load(path.join(h.UI, 'features/harbor/HarborScreen.tsx'));
  const render = () => h.collect(h.renderFn(HarborScreen, { at: { campaignId: 'c', branchId: 'b' } }, 'harborRoot'));
  render();
  await h.flush();

  const textStrings = nodes => nodes.filter(n => n.type === 'Text' || n.type === 'Animated.Text').map(n => n.props.children).flat(Infinity).filter(t => typeof t === 'string');
  h.press(render(), 'move-inspect');
  assert.ok(textStrings(render()).some(t => t.includes('收起不会用掉机会')), 'first preview shows the generic reassurance note once');
  assert.ok(textStrings(render()).some(t => t.includes('成功机会') || t.includes('成功率')), 'concrete probability info present');

  h.press(render(), 'harbor-cancel');
  h.press(render(), 'move-profession');
  const later = textStrings(render());
  assert.ok(!later.some(t => t.includes('收起不会用掉机会')), 'second preview omits generic note');
  assert.ok(later.some(t => t.includes('用掉') || t.includes('号')), 'concrete cost info still complete');

  // Re-mount with persisted flag -> never shows generic note again.
  h.clearHooks();
  const render2 = () => h.collect(h.renderFn(HarborScreen, { at: { campaignId: 'c', branchId: 'b' } }, 'harborRoot2'));
  render2();
  await h.flush();
  h.press(render2(), 'move-inspect');
  assert.ok(!textStrings(render2()).some(t => t.includes('收起不会用掉机会')), 'persisted seen flag suppresses note after reload');
});

function harborPage() {
  const steps = [
    { candidateRef: 'c-inspect', methodId: 'inspect', title: '查票根', tradeoffs: '占 1 个号，掷骰定结果', availability: 'available', firstStepIntent: '查票根' },
    { candidateRef: 'c-profession', methodId: 'profession', title: '具结调底账', tradeoffs: '占 1 个号，出庭说明', availability: 'available', firstStepIntent: '具结调底账' },
  ];
  return {
    version: 1,
    story: {
      role: '账房', stage: '票柜', scene: 'counter', identity: { role: 'clerk' },
      objective: '怎么办？', opening: '柜前排着人。', line: null, pressure: null,
      remaining: 2, total: 5, end: null, clues: [], promise: null, epilogue: [],
    },
    steps,
    featuredRefs: steps.map(s => s.candidateRef),
    previews: steps.map((step, i) => ({
      step, choice: { decisionPoint: { stateVersion: 1 }, candidateRef: step.candidateRef },
      adjudication: 'fixed', confirm: true, price: '占 1 个号',
      check: i === 0 ? { diceCount: 2, dieSides: 6, difficulty: 4, probability: 0.75 } : undefined,
    })),
    previous: null, resume: null, recoveryOnly: false,
  };
}
