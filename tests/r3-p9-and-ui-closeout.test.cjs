'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHarness } = require('./helpers/r3UiHarness.cjs');

const ROOT = path.resolve(__dirname, '..');

function flattenStyle(style) {
  if (!style) return {};
  if (Array.isArray(style)) return Object.assign({}, ...style.map(flattenStyle));
  return typeof style === 'object' ? style : {};
}

test('P9-1 MainApplication disables OkHttp silent connection-failure retries before loadReactNative', () => {
  const src = fs.readFileSync(
    path.join(ROOT, 'mobile/android/app/src/main/java/com/shineword/app/MainApplication.kt'),
    'utf8',
  );
  const setFactoryIdx = src.indexOf('OkHttpClientProvider.setOkHttpClientFactory');
  const retryFalseIdx = src.indexOf('.retryOnConnectionFailure(false)');
  const loadRnIdx = src.indexOf('loadReactNative(this)');
  assert.ok(setFactoryIdx > 0, 'MainApplication must register custom OkHttpClientFactory');
  assert.ok(retryFalseIdx > setFactoryIdx, 'custom OkHttpClientFactory must disable retryOnConnectionFailure');
  assert.ok(loadRnIdx > retryFalseIdx, 'OkHttpClientFactory must be installed before loadReactNative(this)');
});

test('P9-2a usePlayController segment recovery poll skips unknown-outcome turns and stops looping when ready', () => {
  const src = fs.readFileSync(
    path.join(ROOT, 'mobile/src/ui/features/play/hooks/usePlayController.ts'),
    'utf8',
  );
  assert.match(src, /recovery\.unknownAttemptIds\.length\s*>\s*0/, 'segment poll must exit when unknownAttemptIds exist');
  assert.match(src, /getSegmentReadiness\(projection\.worldId\)/, 'segment poll must check readiness plan before starting interval');
  assert.match(src, /let\s+sawPending\s*=\s*false/, 'segment poll must only notify/refresh after transitioning from pending to ready');
});

test('P9-2b PlayScreen keeps recovery consent across same-signature recovery refreshes and resets when attempts change', () => {
  const h = createHarness({ performanceScale: 0 });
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
  h.stub('theme/index.ts', {
    useTheme: () => ({
      theme: h.THEMES.ink, themeId: 'ink', globalThemeId: 'ink', themeIdForWorld: () => 'ink',
      themeForWorld: () => h.THEMES.ink,
    }),
    THEMES: h.THEMES,
  });

  let recoverCalls = 0;
  const controller = {
    campaignId: 'camp-p9',
    branchId: 'branch-p9',
    turns: [],
    intent: 'risky beta',
    busy: false,
    error: null,
    notice: null,
    recovery: {
      intent: 'risky beta',
      expectedStateVersion: 9,
      frozen: true,
      unknownAttemptIds: ['narrator:branch-p9:turn-0010#a1'],
      roll: null,
    },
    encounter: null,
    pendingBeat: null,
    hits: [],
    guidance: null,
    decision: null,
    projection: { campaignStatus: 'active', stateVersion: 9, worldId: 'demo', quests: [], party: [], discoveries: [] },
    sceneEncounterOptions: [],
    submit: async () => {},
    recoverTurn: async () => { recoverCalls += 1; },
    beginSceneEncounter: async () => {},
    submitGuidanceStep: () => {},
    onChangeIntent: () => {},
    setIntent: () => {},
    setError: () => {},
    setNotice: () => {},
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

  const { PlayScreen } = h.load(path.join(h.UI, 'screens/PlayScreen.tsx'));
  const render = () => h.collect(h.renderFn(PlayScreen, {}, 'rootPlayP9'));

  let nodes = render();
  let approveBtn = nodes.find(n => n.props?.testID === 'approve-attempt-0');
  let recoverBtn = nodes.find(n => n.props?.testID === 'play-recover-turn');
  assert.ok(approveBtn && recoverBtn, 'recovery consent and confirm buttons render');
  assert.equal(recoverBtn.props.disabled, true, 'confirm starts disabled before consent');

  approveBtn.props.onPress();
  nodes = render();
  recoverBtn = nodes.find(n => n.props?.testID === 'play-recover-turn');
  assert.equal(recoverBtn.props.disabled, false, 'confirm enables after approving unknown attempt');

  // Simulate refresh() producing a brand-new recovery object with the same version + unknownAttemptIds
  controller.recovery = {
    intent: 'risky beta',
    expectedStateVersion: 9,
    frozen: true,
    unknownAttemptIds: ['narrator:branch-p9:turn-0010#a1'],
    roll: null,
  };
  nodes = render();
  recoverBtn = nodes.find(n => n.props?.testID === 'play-recover-turn');
  assert.equal(recoverBtn.props.disabled, false, 'same-signature recovery refresh must not wipe consent');

  recoverBtn.props.onPress();
  assert.equal(recoverCalls, 1, 'enabled confirm button invokes recoverTurn');

  // When unknownAttemptIds changes, consent must reset for safety
  controller.recovery = {
    intent: 'risky beta',
    expectedStateVersion: 9,
    frozen: true,
    unknownAttemptIds: ['narrator:branch-p9:turn-0010#a1', 'narrator:branch-p9:turn-0010#a2'],
    roll: null,
  };
  nodes = render();
  recoverBtn = nodes.find(n => n.props?.testID === 'play-recover-turn');
  assert.equal(recoverBtn.props.disabled, true, 'changed unknownAttemptIds must reset consent');
  h.dispose();
});

test('UI-1 ChoiceRow renders CJK badge inside View pill without numeric monospace font while keeping numeric badges tabular', () => {
  const h = createHarness({ performanceScale: 0 });
  h.stub('theme/index.ts', {
    useTheme: () => ({ theme: h.THEMES.ink, themeId: 'ink' }),
    THEMES: h.THEMES,
  });
  const { ChoiceRow } = h.load(path.join(h.UI, 'features/story/ChoiceList.tsx'));

  const cjkNodes = h.collect(h.renderFn(ChoiceRow, {
    testID: 'story-choice-observe',
    title: '观察周围环境',
    cost: '',
    mode: 'direct',
    marker: '先看办法',
    onPress: () => {},
  }, 'choiceCjk'));
  const cjkBadgeText = cjkNodes.find(n => n.type === 'Text' && n.props?.children === '先看办法');
  assert.ok(cjkBadgeText, '先看办法 text node rendered');
  const cjkStyle = flattenStyle(cjkBadgeText.props.style);
  assert.equal(cjkBadgeText.props.numberOfLines, 1);
  assert.notEqual(cjkStyle.fontFamily, h.THEMES.ink.font.numeric, 'Chinese badge must not force numeric monospace font');
  assert.equal(cjkStyle.borderWidth, undefined, 'pill border belongs on wrapper View, not Text');

  const numNodes = h.collect(h.renderFn(ChoiceRow, {
    testID: 'move-inspect',
    title: '查票根',
    cost: '占一个号',
    mode: 'preview',
    marker: '75%',
    onPress: () => {},
  }, 'choiceNum'));
  const numBadgeText = numNodes.find(n => n.type === 'Text' && n.props?.children === '75%');
  assert.ok(numBadgeText, '75% badge rendered');
  const numStyle = flattenStyle(numBadgeText.props.style);
  assert.equal(numStyle.fontFamily, h.THEMES.ink.font.numeric, 'numeric badge keeps numeric font');
  h.dispose();
});

test('UI-2 StoryHeader IconAction stretches label width with center alignment to prevent 420dpi single-char wrap', () => {
  const h = createHarness({ dims: { width: 411, height: 914, fontScale: 1 } });
  h.stub('theme/index.ts', {
    useTheme: () => ({ theme: h.THEMES.fantasy, themeId: 'fantasy' }),
    THEMES: h.THEMES,
  });
  const { StoryHeader } = h.load(path.join(h.UI, 'features/story/StoryHeader.tsx'));
  const nodes = h.collect(h.renderFn(StoryHeader, {
    location: 'Phase 9.5 synthetic QA world',
    onBack: () => {},
    onJournal: () => {},
    onMore: () => {},
    journalTestID: 'play-journal',
    moreTestID: 'play-menu',
  }, 'header420'));

  const journalBtn = nodes.find(n => n.props?.testID === 'play-journal');
  assert.ok(journalBtn, 'play-journal rendered');
  const btnStyle = flattenStyle(typeof journalBtn.props.style === 'function' ? journalBtn.props.style({ pressed: false }) : journalBtn.props.style);
  assert.ok(btnStyle.minWidth >= 52, `IconAction minWidth should be >=52, got ${btnStyle.minWidth}`);

  const journalLabel = nodes.find(n => n.type === 'Text' && n.props?.children === '手记');
  assert.ok(journalLabel, '手记 text rendered');
  const lblStyle = flattenStyle(journalLabel.props.style);
  assert.equal(journalLabel.props.numberOfLines, 1);
  assert.equal(lblStyle.alignSelf, 'stretch');
  assert.equal(lblStyle.textAlign, 'center');
  h.dispose();
});
