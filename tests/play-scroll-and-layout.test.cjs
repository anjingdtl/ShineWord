'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const { createHarness } = require('./helpers/r3UiHarness.cjs');

function loadPlayScrollState() {
  const file = path.join(__dirname, '..', 'mobile/src/ui/features/play/playScrollState.ts');
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  new Function('exports', 'require', code)(exports, require);
  return exports;
}

function flattenStyle(style) {
  if (!style) return {};
  if (Array.isArray(style)) return Object.assign({}, ...style.map(flattenStyle));
  return style && typeof style === 'object' ? style : {};
}

test('playScrollState: NarrativeFeed hysteresis and layout-resize cooldown block oscillation', () => {
  const s = loadPlayScrollState();
  const t0 = 10_000;
  // Reader scrolls up from bottom: small wobble (< 140dp) stays in latest mode.
  assert.equal(
    s.resolveNarrativeReviewState({
      currentReviewing: false,
      contentOffsetY: 500,
      contentHeight: 1200,
      viewportHeight: 600,
      nowMs: t0,
      layoutGuardUntilMs: 0,
    }),
    false,
    'distance=100 inside hysteresis band does not flip to reviewing',
  );
  // Scrolling genuinely upward (> 140dp) enters reviewing mode.
  assert.equal(
    s.resolveNarrativeReviewState({
      currentReviewing: false,
      contentOffsetY: 400,
      contentHeight: 1200,
      viewportHeight: 600,
      nowMs: t0,
      layoutGuardUntilMs: 0,
    }),
    true,
  );
  // Scrolling down close to bottom (distance=10 <= 24) exits reviewing mode.
  assert.equal(
    s.resolveNarrativeReviewState({
      currentReviewing: true,
      contentOffsetY: 590,
      contentHeight: 1200,
      viewportHeight: 600,
      nowMs: t0 + 100,
      layoutGuardUntilMs: 0,
    }),
    false,
  );
  // Immediately after exiting reviewing, viewport shrinks from 600 -> 200 (as if dock+stage mounted),
  // making distance suddenly jump from 10 -> 410. Inside cooldown guard, state MUST NOT ping-pong back.
  assert.equal(
    s.resolveNarrativeReviewState({
      currentReviewing: false,
      contentOffsetY: 590,
      contentHeight: 1200,
      viewportHeight: 200,
      nowMs: t0 + 160,
      layoutGuardUntilMs: t0 + 100 + s.LAYOUT_RESIZE_COOLDOWN_MS,
    }),
    false,
    'viewport shrink recoil inside cooldown must not flip back to reviewing',
  );
});

test('playScrollState: floating jump pill uses wide hysteresis and Harbor stage collapse checks overflow floor', () => {
  const s = loadPlayScrollState();
  // Dock top at y=1100, viewport height 700.
  assert.equal(
    s.resolveJumpPillVisible({ currentlyVisible: false, scrollY: 0, viewportHeight: 700, contentHeight: 1500, dockY: 1100 }),
    true,
    'dock 400dp below fold shows floating jump pill',
  );
  // Scroll down until dock is 10dp below fold (<= 24) -> hides pill.
  assert.equal(
    s.resolveJumpPillVisible({ currentlyVisible: true, scrollY: 390, viewportHeight: 700, contentHeight: 1500, dockY: 1100 }),
    false,
  );
  // Small upward wobble (dock 90dp below fold, between 24 and 160) keeps pill hidden.
  assert.equal(
    s.resolveJumpPillVisible({ currentlyVisible: false, scrollY: 310, viewportHeight: 700, contentHeight: 1500, dockY: 1100 }),
    false,
  );

  // HarborScreen short overflow (< 220dp): collapsing stage would snap offset back to 0 -> refuse collapse.
  assert.equal(
    s.resolveHarborStageCollapsed({
      currentlyCollapsed: false,
      contentOffsetY: 80,
      contentHeight: 500,
      viewportHeight: 380,
      nowMs: 1000,
      guardUntilMs: 0,
    }),
    false,
    'short content overflow does not collapse DynamicStage',
  );
  // Generous overflow (>= 220dp) collapses cleanly past 64dp and honors cooldown.
  assert.equal(
    s.resolveHarborStageCollapsed({
      currentlyCollapsed: false,
      contentOffsetY: 80,
      contentHeight: 700,
      viewportHeight: 380,
      nowMs: 1000,
      guardUntilMs: 0,
    }),
    true,
  );
  assert.equal(
    s.resolveHarborStageCollapsed({
      currentlyCollapsed: true,
      contentOffsetY: 0,
      contentHeight: 700,
      viewportHeight: 540,
      nowMs: 1100,
      guardUntilMs: 1350,
    }),
    true,
    'collapse cooldown prevents snap-back loop',
  );

  // Landing clamp.
  assert.equal(s.computeLandingScrollY(500, 1200, 700), 488);
  assert.equal(s.computeLandingScrollY(900, 1200, 700), 500, 'clamps to maxScroll');
  assert.equal(s.computeLandingScrollY(100, 400, 700), 0, 'non-overflowing content lands at 0');
});

test('NarrativeFeed: onLayout resize never teleports scroll back to turn top and blocks ping-pong onReview', () => {
  const h = createHarness({ dims: { width: 390, height: 844, fontScale: 1.0 }, performanceScale: 0 });
  const listCalls = [];
  const scheduled = [];
  const origSetTimeout = global.setTimeout;
  const origClearTimeout = global.clearTimeout;
  let nextTimerId = 1;
  const pendingTimers = new Map();
  global.setTimeout = (fn, ms) => {
    const id = nextTimerId++;
    pendingTimers.set(id, { fn, ms });
    scheduled.push({ id, ms });
    return id;
  };
  global.clearTimeout = (id) => { pendingTimers.delete(id); };

  // Inject mock FlatList that captures ref scroll methods.
  const origFlatList = h.reactNative.FlatList;
  h.reactNative.FlatList = (props) => {
    if (props.ref) {
      props.ref.current = {
        scrollToEnd: (opts) => listCalls.push(['scrollToEnd', opts]),
        scrollToIndex: (opts) => listCalls.push(['scrollToIndex', opts]),
        scrollToOffset: (opts) => listCalls.push(['scrollToOffset', opts]),
      };
    }
    return h.jsx('FlatList', props);
  };

  try {
    h.stub('theme/ornaments/BackgroundPattern.tsx', { BackgroundPattern: () => null });
    const { NarrativeFeed } = h.load(path.join(h.UI, 'features/play/NarrativeFeed.tsx'));
    const reviews = [];
    const turns = [
      { turnId: 't1', choice: '查孔口', result: '未能成功', text: '你蹲到孔口旁，仔细比对深度表。', stateVersion: 1 },
    ];

    const renderFeed = (extra = {}) =>
      h.collect(
        h.renderFn(
          NarrativeFeed,
          { turns, goal: '记录读数', busy: false, onReview: (v) => reviews.push(v), ...extra },
          'nfRoot',
        ),
      );

    let nodes = renderFeed();
    // Flush initial new-turn timer once.
    for (const [id, entry] of [...pendingTimers]) { pendingTimers.delete(id); entry.fn(); }
    assert.equal(listCalls.length, 1, 'initial latest turn positions once');
    assert.equal(listCalls[0][0], 'scrollToIndex');
    listCalls.length = 0;

    // Now simulate FlatList resizing (e.g. DynamicStage / dock layout change) WITHOUT a new turn.
    const flatList = nodes.find(n => n.type === 'FlatList');
    assert.ok(flatList);
    flatList.props.onLayout({ nativeEvent: { layout: { height: 700 } } });
    flatList.props.onLayout({ nativeEvent: { layout: { height: 220 } } });
    for (const [id, entry] of [...pendingTimers]) { pendingTimers.delete(id); entry.fn(); }
    assert.equal(listCalls.length, 0, 'arbitrary onLayout resize must NEVER teleport scroll position');

    // Simulate user scrolling near bottom while layout just shrank (cooldown active): zero oscillation!
    flatList.props.onScrollBeginDrag();
    flatList.props.onScroll({
      nativeEvent: {
        contentOffset: { y: 500 },
        contentSize: { height: 1200 },
        layoutMeasurement: { height: 220 },
      },
    });
    assert.deepEqual(reviews, [], 'layout-shrink recoil inside cooldown does not flip reviewing');

    // Advance past cooldown, scroll genuinely upward -> enters reviewing once; repeat events do not spam.
    h.advance(400);
    flatList.props.onScroll({
      nativeEvent: {
        contentOffset: { y: 100 },
        contentSize: { height: 1200 },
        layoutMeasurement: { height: 600 },
      },
    });
    flatList.props.onScroll({
      nativeEvent: {
        contentOffset: { y: 90 },
        contentSize: { height: 1200 },
        layoutMeasurement: { height: 600 },
      },
    });
    assert.deepEqual(reviews, [true], 'onReview emits once without per-frame spam');
  } finally {
    h.reactNative.FlatList = origFlatList;
    global.setTimeout = origSetTimeout;
    global.clearTimeout = origClearTimeout;
    h.dispose();
  }
});

test('PlayScreen non-battle uses unified single-scroll flow with zero nested scroll or choice occlusion', async () => {
  const h = createHarness({ dims: { width: 390, height: 844, fontScale: 1.0 }, insets: { top: 24, bottom: 24, left: 0, right: 0 }, performanceScale: 0 });
  const scrollCalls = h.scrollCalls;

  try {
    h.stub('theme/ornaments/BackgroundPattern.tsx', { BackgroundPattern: () => null });
    h.stub('features/play/CampaignProgressCard.tsx', { CampaignProgressCard: () => null, useCampaignProgress: () => null });
    h.stub('features/play/panels/GameInfoPanel.tsx', { GameInfoPanel: () => null });
    h.stub('theme/ThemeContext.tsx', {
      useTheme: () => ({
        theme: h.THEMES.ink, themeId: 'ink', globalThemeId: 'ink',
        themeIdForWorld: () => 'ink', themeForWorld: () => h.THEMES.ink,
      }),
      ThemeScope: props => h.jsx(h.React.Fragment, { children: props.children }),
      ScanlineOverlay: () => null,
      THEMES: h.THEMES,
    });
    h.stub('theme/index.ts', {
      useTheme: () => ({
        theme: h.THEMES.ink, themeId: 'ink', globalThemeId: 'ink',
        themeIdForWorld: () => 'ink', themeForWorld: () => h.THEMES.ink,
      }),
      THEMES: h.THEMES,
    });

    const controller = {
      campaignId: 'c-ux', branchId: 'b-ux',
      turns: [
        { turnId: 't1', choice: '核对孔口与班报', result: '未能成功', text: '你蹲到孔口和钻具旁，眼睛在深度表与班报之间来回。\n封孔用料还摆在孔旁。', stateVersion: 1 },
      ],
      intent: '', busy: false, error: null, notice: null, recovery: null,
      encounter: null, pendingBeat: null, hits: [],
      guidance: {
        decisionPoint: { stateVersion: 1, branchId: 'b-ux' },
        steps: [
          { candidateRef: 's1', methodId: 'm1', availability: 'available', title: '对照孔口与班报，抄录异常读数', firstStepIntent: '抄录读数', tradeoffs: '靠近孔口' },
          { candidateRef: 's2', methodId: 'm2', availability: 'available', title: '请老周以值班员身份作见证', firstStepIntent: '找老周', tradeoffs: '可能担心担责' },
        ],
      },
      decision: null,
      projection: { campaignStatus: 'active', stateVersion: 1, worldId: 'w', player: { name: '阿德' }, quests: [], party: [], discoveries: [], title: '岭南笔记 1-4', clockSeconds: 2100 },
      sceneEncounterOptions: [],
      combat: { target: null, movementOptions: [], dashZones: [], joinable: [], disabledAlly: null, requestId: () => 'r' },
      submit: async () => {}, submitGuidanceStep() {}, onChangeIntent(v) { controller.intent = v; }, setIntent(v) { controller.intent = v; },
      setError() {}, setNotice() {}, lockTarget() {}, refresh: async () => {},
      checkAttackTarget: async () => ({ allowed: true }), encounterCall: async () => {}, partyCall: async () => {},
      rest: async () => {}, rewind: async () => null, exportSave: async () => {},
      previewReplanReplay: async () => ({}), confirmReplanReplay: async () => {},
    };
    h.stub('features/play/hooks/usePlayController.ts', { usePlayController: () => controller });

    const { PlayScreen } = h.load(path.join(h.UI, 'screens/PlayScreen.tsx'));
    const render = () => h.collect(h.renderFn(PlayScreen, {}, 'playUnified'));

    let nodes = render();
    const readingScroll = h.findByTestID(nodes, 'play-reading-scroll');
    assert.ok(readingScroll && readingScroll.type === 'ScrollView', 'single outer reading ScrollView exists');

    // No nested FlatList or nested ScrollView for play-dock in normal reading mode.
    assert.equal(nodes.filter(n => n.type === 'FlatList').length, 0, 'no nested FlatList in unified reading mode');
    const playDock = h.findByTestID(nodes, 'play-dock');
    assert.ok(playDock && playDock.type === 'View', 'play-dock is flow View, not nested ScrollView');

    // PlayHeader stays fixed above the unified ScrollView; choices sit after story inside the scroll.
    const headerIdx = nodes.findIndex(n => n.props.testID === 'play-journal');
    const scrollIdx = nodes.indexOf(readingScroll);
    const theaterIdx = nodes.findIndex(n => n.props.testID === 'story-theater');
    const decisionIdx = nodes.findIndex(n => n.props.testID === 'play-decision-section');
    assert.ok(headerIdx >= 0 && headerIdx < scrollIdx, 'PlayHeader sits fixed above reading ScrollView');
    assert.ok(scrollIdx < theaterIdx && theaterIdx < decisionIdx, 'story theater precedes decision section inside single scroll');

    // Floating jump pill starts hidden; appears when choices are far below fold without hiding choices.
    assert.equal(h.findByTestID(nodes, 'return-to-choice'), undefined);
    const decisionNode = h.findByTestID(nodes, 'play-decision-section');
    decisionNode.props.onLayout({ nativeEvent: { layout: { y: 1200, height: 420 } } });
    readingScroll.props.onScroll({
      nativeEvent: {
        contentOffset: { y: 0 },
        contentSize: { height: 1620 },
        layoutMeasurement: { height: 700 },
      },
    });
    nodes = render();
    const pill = h.findByTestID(nodes, 'return-to-choice');
    assert.ok(pill, 'floating return-to-choice pill appears when scrolled far above choices');
    assert.ok(h.findByTestID(nodes, 'play-decision-section'), 'choices remain in flow without unmounting');
    const pillStyle = flattenStyle(typeof pill.props.style === 'function' ? pill.props.style({ pressed: false }) : pill.props.style);
    assert.ok((pillStyle.minHeight ?? 0) >= 48, 'floating pill keeps >=48dp touch target');

    // Tapping floating pill scrolls smoothly to choices and hides pill.
    scrollCalls.length = 0;
    pill.props.onPress();
    assert.ok(scrollCalls.some(([kind, opts]) => kind === 'scrollTo' && opts.y === 1184), 'pill jumps straight to decision section');
    assert.equal(h.findByTestID(render(), 'return-to-choice'), undefined, 'pill hides immediately after jump');

    // Tapping 自己写 keeps editor cleanly mounted (no state loss when pinning dock).
    h.press(render(), 'play-write');
    nodes = render();
    assert.ok(h.findByTestID(nodes, 'play-composer'), 'play-composer stays mounted when dock pins for editing');
    assert.ok(h.findByTestID(nodes, 'play-submit'), 'play-submit visible while editing');
    assert.equal(h.findByTestID(nodes, 'play-decision-section'), undefined, 'inline decision section yields to pinned composer');

    // Cancelling returns cleanly to unified reading + choices and scrolls choices back into view.
    scrollCalls.length = 0;
    h.press(nodes, 'play-composer-cancel');
    nodes = render();
    assert.equal(h.findByTestID(nodes, 'play-composer'), undefined);
    assert.ok(h.findByTestID(nodes, 'play-decision-section'), 'unified choices restore after leaving editor');
    await h.flush();
    assert.ok(scrollCalls.length >= 1, 'cancelling editor returns scroll cleanly to choices');
  } finally {
    h.dispose();
  }
});
