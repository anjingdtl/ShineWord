/**
 * Run from project root after npm run build:core.
 * All data is synthetic. No Android device, network, credentials or persistent DB.
 * Prints observations, including failing cases. Exit 1 means unmet expectations.
 */
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '../../..');
const core = name => require(path.join(root, 'dist/application', name));
const { needsConfirmation } = core('game/freeformMethodMatch');
const { buildBookRegistry } = core('world/bookRegistry');
const { splitSegmentBodyIntoWindows } = core('worldBuild/txtDocumentAgent');
const { modelBudgetFromProfile } = core('worldBuild/profileModelBudget');
const { freezeRunConfig } = core('worldBuild/runConfig');
const { resolveProfileCapabilitiesWithDefaults } = core('llm/modelCapabilityDefaults');
const findings = [];
function check(name, pass, actual) {
  findings.push({ name, status: pass ? 'PASS' : 'FAIL', actual });
}

// Exercise PlayScreen's actual callback routing with a spy in place of the
// controller. Evaluate the real PlayActionArea and useContextualActions.
// Only the row's onPress matters here, so JSX leaf views are opaque.
const jsx = (type, props) => ({ type, props });
let cursor = 0;
const state = [];
const react = {
  useState(initial) {
    const i = cursor++;
    if (!(i in state)) state[i] = initial;
    return [state[i], v => { state[i] = typeof v === 'function' ? v(state[i]) : v; }];
  },
  useRef: value => ({ current: value }),
  useMemo: f => f(),
  useEffect() {},
};
const theme = { id: 'ink', space: {}, text: {}, type: {}, onRaised: {}, bg: {} };
const propsFor = {
  react,
  'react/jsx-runtime': { jsx, jsxs: jsx },
  'react-native': {
    Platform: { select: options => options.android },
    StyleSheet: { create: o => o }, Keyboard: { isVisible: () => false },
  },
  'react-native-safe-area-context': { useSafeAreaInsets: () => ({}) },
  '@react-navigation/native': { useNavigation: () => ({}) },
  ThemeContext: { useTheme: () => ({ theme, themeIdForWorld: () => 'ink' }) },
  tokens: { THEMES: { ink: theme } },
  actionAvailability: core('campaign/actionAvailability'),
  CampaignProgressCard: { useCampaignProgress: () => null },
  QuayResponse: { usePerformance: () => ({ scale: 0 }) },
  typography: { typeStyle: () => ({}) },
  ChoiceList: { ChoiceRow: 'ChoiceRow', InlinePreview: 'InlinePreview' },
};
const requireUi = id => propsFor[id] ?? propsFor[id.split('/').at(-1)] ?? {};
function load(name) {
  const file = path.join(root, 'mobile/src/ui', name);
  const js = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    fileName: file,
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  }).outputText;
  const out = {};
  new Function('require', 'exports', js)(requireUi, out);
  return out;
}
function find(node, match) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const child of node) { const result = find(child, match); if (result) return result; }
  } else if (node.props) {
    return match(node) ? node : find(node.props.children, match);
  }
}
function checkPreview() {
  propsFor.useContextualActions = load('features/play/hooks/useContextualActions.ts');
  propsFor.PlayActionArea = load('features/play/PlayActionArea.tsx');
  const { PlayActionArea } = propsFor.PlayActionArea;
  const calls = [];
  const step = { candidateRef: 'a', methodId: 'inspect', availability: 'available',
    title: '查票根', firstStepIntent: '核对渡口票根', tradeoffs: '耗用一个号' };
  const controller = {
    campaignId: 'demo', branchId: 'b', turns: [], busy: false, intent: '',
    projection: { campaignStatus: 'active', stateVersion: 1, worldId: 'demo', quests: [], party: [], discoveries: [] },
    guidance: { decisionPoint: { stateVersion: 1 }, steps: [step] },
    sceneEncounterOptions: [{ sceneName: '巷口', sceneEntryId: 'demo-zone' }],
    submit: value => calls.push(['submit', value]),
    beginSceneEncounter: value => calls.push(['beginSceneEncounter', value]),
    submitGuidanceStep: value => calls.push(['submitGuidanceStep', value.title]),
  };
  propsFor.usePlayController = { usePlayController: () => controller };
  const { PlayScreen } = load('screens/PlayScreen.tsx');
  for (const id of ['observe', 'enter-scene-conflict']) {
    calls.length = 0;
    state.length = 0;
    const render = () => {
      cursor = 0;
      const body = PlayScreen().props.children;
      const area = find(body.type(body.props), el => el.type === PlayActionArea);
      assert.equal(area.props.disabled, false);
      return PlayActionArea(area.props);
    };
    const row = testID => find(render(), el => el.props.testID === testID).props;
    row('guidance-step-a').onPress();
    assert.equal(row('guidance-step-a').expanded, true);
    assert.equal(calls.length, 0);
    const next = row('story-choice-' + id);
    assert.equal(next.disabled, false);
    next.onPress();
    check('preview -> ' + id + ' requires separate confirmation', calls.length === 0, {
      controllerCalls: [...calls], guidanceStillExpanded: row('guidance-step-a').expanded,
      ...(id === 'observe' ? { matchedByFreeformConfirmation: needsConfirmation('观察周围环境', [step]) } : {}),
    });
  }
}
// Read the border actually selected by TextField, including its focus handler.
// Composite a translucent stroke over the field fill before linearizing sRGB.
function checkFieldContrast() {
  const { THEMES } = load('theme/tokens.ts');
  const { TextField } = load('components/TextField.tsx');
  const hex = color => {
    assert.match(color, /^#[0-9a-f]{6}$/i);
    return color.slice(1).match(/../g).map(pair => parseInt(pair, 16));
  };
  const luminance = rgb => {
    const [r, g, b] = rgb.map(channel => {
      const x = channel / 255;
      return x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4;
    });
    return .2126 * r + .7152 * g + .0722 * b;
  };
  const ratio = (a, b) => (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
  const original = propsFor.ThemeContext.useTheme;
  for (const [id, skin] of Object.entries(THEMES)) {
    state.length = 0;
    propsFor.ThemeContext.useTheme = () => ({ theme: skin });
    for (const phase of ['normal', 'focused']) {
      cursor = 0;
      const field = TextField({ value: '', onChangeText() {}, testID: 'probe' });
      const frame = find(field, el => el.props.style?.some?.(s => s?.borderColor));
      const { borderColor, backgroundColor } = frame.props.style.find(s => s?.borderColor);
      const fill = hex(backgroundColor);
      const rgba = borderColor.startsWith('rgba(') ? borderColor.slice(5, -1).split(',').map(Number) : null;
      const line = rgba ? fill.map((v, i) => rgba[i] * rgba[3] + v * (1 - rgba[3])) : hex(borderColor);
      const ratios = Object.fromEntries(Object.entries({ fill: backgroundColor,
        raised: skin.bg.raised, base: skin.bg.base }).map(([label, color]) =>
        [label, +ratio(luminance(line), luminance(hex(color))).toFixed(3)]));
      check(id + ' TextField ' + phase + ' outline on raised surface',
        Math.max(ratios.fill, ratios.raised) >= 3, { borderColor, backgroundColor, ratios });
      if (phase === 'normal') find(field, el => el.props.testID === 'probe').props.onFocus();
    }
  }
  propsFor.ThemeContext.useTheme = original;
}
async function checkTxt() {
  const profile = { id: 'qa', name: 'qa', model: 'demo-local-model', endpoint: 'https://example.invalid',
    capabilities: { supportsJson: true, reportsUsage: true } };
  const frozen = freezeRunConfig(profile, modelBudgetFromProfile(profile));
  check('missing context is marked fallback', frozen.contextWindowSource === 'fallback',
    { defaulted: resolveProfileCapabilitiesWithDefaults(profile).contextWindowDefaulted,
      context: frozen.contextWindowTokens, source: frozen.contextWindowSource });

  const budget = 1024;
  const split = splitSegmentBodyIntoWindows('[S1 第十章 渡口夜雨]\n' + '甲'.repeat(1023), budget);
  check('window budget includes segment header', split.every(w => w.estimatedTokens <= budget),
    { budget, estimated: split.map(w => w.estimatedTokens) });

  if (process.argv.includes('--compare-r1')) {
    // Only the registry function comes from R1. Its helper dependencies are
    // resolved against the current build. This is not a full R1 re-build.
    const { execFileSync } = require('node:child_process');
    const { createRequire } = require('node:module');
    const source = execFileSync('git', ['show', '552a2b3:src/application/world/bookRegistry.ts'],
      { cwd: root, encoding: 'utf8' });
    const js = ts.transpileModule(source, { compilerOptions: {
      target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS,
    }}).outputText;
    const baseline = {};
    new Function('require', 'exports', js)(
      createRequire(path.join(root, 'dist/application/world/bookRegistry.js')), baseline);
    await checkRegistry(baseline.buildBookRegistry, 'R1 registry');
  }
  await checkRegistry(buildBookRegistry, 'current registry');
}
async function checkRegistry(build, name) {
  let calls = 0;
  let job;
  const stored = [];
  const result = await build({
    worldId: 'demo', modelFingerprint: 'demo', contentHash: 'demo',
    segmentBody: '[S1 北渡]\n北渡的陈青被人称作掌柜。\n\n[S2 南渡]\n南渡的周白也是掌柜，两人隔河相望。',
    createdAt: '2026-12-24T00:00:00Z',
    worldStore: {
      getJob: async () => job,
      upsertJob: async value => { job = value; },
      upsertEntity: async value => { stored.push(value.name); },
    },
    complete: async () => {
      calls++;
      return { text: JSON.stringify({ entities: ['陈青', '周白'].map(name =>
        ({ type: 'character', key: name, name, aliases: ['掌柜'] })) }) };
    },
  });
  assert.equal(calls, 1);
  check(name + ' preserves distinct people sharing a title',
    stored.length === 2 && result.entities.length === 2,
    { stored, seeds: result.entities, status: job.status });
}
(async () => {
  checkPreview();
  checkFieldContrast();
  await checkTxt();
  console.log(JSON.stringify(findings, null, 2));
  if (findings.some(f => f.status === 'FAIL')) process.exitCode = 1;
})().catch(e => { console.error(e); process.exitCode = 2; });
