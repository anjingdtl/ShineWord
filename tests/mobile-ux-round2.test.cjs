/**
 * Round-2 regression tests for the mobile story surfaces.
 *
 * The real TSX is rendered with stubbed hooks, platform components and ports,
 * so every assertion here is about behaviour a player can trigger — a tap that
 * must not commit, a back press that must close the top layer, a hit area that
 * must reach 48 dp — and not about the shape of the source text.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

const ROOT = path.resolve(__dirname, '..');
const UI = path.join(ROOT, 'mobile/src/ui');

// ---------------------------------------------------------------- hooks
let current = null;
let hookIndex = 0;
const hookState = new Map();
let dims = { width: 360, height: 720, fontScale: 1 };
const backHandlers = [];
const keyboardListeners = {};
let frames = [];
let clock = 1_700_000_000_000;
const realNow = Date.now;
Date.now = () => clock;
global.requestAnimationFrame = fn => { frames.push(fn); return frames.length; };
global.cancelAnimationFrame = () => {};

const React = {
  createElement:(type,props)=>({type,props}),
  useState(initial) {
    const key = `${current}:${hookIndex++}`;
    if (!hookState.has(key)) hookState.set(key, initial);
    return [hookState.get(key), value => {
      hookState.set(key, typeof value === 'function' ? value(hookState.get(key)) : value);
    }];
  },
  useRef(initial) {
    const key = `${current}:${hookIndex++}`;
    if (!hookState.has(key)) hookState.set(key, { current: initial });
    return hookState.get(key);
  },
  useEffect(fn, deps) {
    const key = `${current}:${hookIndex++}`;
    const previous = hookState.get(key);
    const changed = !previous || !deps || deps.length !== previous.deps.length
      || deps.some((dep, index) => !Object.is(dep, previous.deps[index]));
    if (changed) { hookState.set(key, { deps }); fn(); }
  },
  useLayoutEffect(fn, deps) { React.useEffect(fn, deps); },
  useMemo(fn) { hookIndex++; return fn(); },
  useCallback(fn) { hookIndex++; return fn; },
  useContext() { return {}; },
};
const jsx = (type, props) => ({ type, props: props ?? {} });
const navigation = {
  popTo() {}, replace() {}, navigate() {}, goBack() {}, canGoBack: () => false,
};

const theme = {
  space: { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 },
  type: new Proxy({}, { get: () => ({ fontSize: 16, lineHeight: 24 }) }),
  text: { primary: '#fff', secondary: '#ccc', muted: '#999' },
  onRaised: { primary: '#fff', secondary: '#ccc' },
  bg: { base: '#000', overlay: '#111' },
  border: { color: '#333', colorStrong: '#666', hairline: 1 },
  accent: { primary: '#c33', secondary: '#c33' },
  accentOnBase: '#c33',
  semanticText: { good: '#3c3', bad: '#c33' },
  semantic: { bad: '#c33' },
  die: { fill: '#222', text: '#fff' },
  radius: { sm: 4, md: 8, lg: 12 },
  touch: { min: 48 },
  font: { ui: 'sans', numeric: 'mono' },
  scheme: 'dark',
  onAccent: '#fff',
};

const scrolls = [];
const reactNative = {
  View: 'View', Text: 'Text', Pressable: 'Pressable', TextInput: 'TextInput',
  ScrollView: props => {
    if (props.ref) props.ref.current = { scrollTo: options => { scrolls.push(options); } };
    return { type: 'ScrollView', props };
  },
  StyleSheet: { create: styles => styles, hairlineWidth: 1, absoluteFill: {} },
  BackHandler: {
    addEventListener(_name, handler) { backHandlers.push(handler); return { remove() {} }; },
  },
  Keyboard: {
    dismiss() {},
    isVisible: () => false,
    addListener(name, handler) { keyboardListeners[name] = handler; return { remove() {} }; },
  },
  useWindowDimensions: () => dims,
  PixelRatio: { getFontScale: () => dims.fontScale },
  Platform: { OS: 'android', select: options => options.android ?? options.default },
  Animated: {
    View: 'Animated.View',
    Value: class { constructor(value) { this.value = value; } setValue() {} interpolate() { return 0; } },
    timing: () => ({ start() {} }),
  },
};

// ---------------------------------------------------------------- module loader
const stubs = new Map();
const loaded = new Map();
function stub(relative, exports) { stubs.set(path.join(UI, relative), exports); }
function resolve(fromDir, request) {
  const base = path.resolve(fromDir, request);
  for (const candidate of [`${base}.tsx`, `${base}.ts`, path.join(base, 'index.tsx'), path.join(base, 'index.ts')]) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}
function load(file) {
  if (loaded.has(file)) return loaded.get(file);
  if (stubs.has(file)) { loaded.set(file, stubs.get(file)); return stubs.get(file); }
  const source = fs.readFileSync(file, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX,
      target: ts.ScriptTarget.ES2022, esModuleInterop: true,
    },
  }).outputText;
  const instance = new Module(file, module);
  instance.filename = file;
  instance.paths = Module._nodeModulePaths(path.dirname(file));
  instance.require = request => {
    if(request==='react-native-reanimated')return {__esModule:true,default:{View:'Animated.View',Text:'Animated.Text'},cancelAnimation:()=>{},FadeIn:{delay(){return this},duration(){return this}},useSharedValue:value=>({value}),useAnimatedStyle:()=>({}),withTiming:v=>v};
    if(request==='react-native-gesture-handler')return {GestureDetector:'GestureDetector',Gesture:{Pan:()=>({runOnJS(){return this},onUpdate(){return this},onEnd(){return this},onFinalize(){return this}})}};
    if(request==='@react-native-async-storage/async-storage')return {getItem:async()=>null};
    if (request === 'react') return React;
    if (request === 'react/jsx-runtime') return { jsx, jsxs: jsx, Fragment: 'Fragment' };
    if (request === 'react-native') return reactNative;
    if (request === '@react-navigation/native') {
      return { useNavigation: () => navigation, useRoute: () => ({ params: {} }) };
    }
    if (request === '@react-navigation/native-stack') return {};
    if (request === 'react-native-safe-area-context') {
      return { useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) };
    }
    if (request.startsWith('.')) {
      const target = resolve(path.dirname(file), request);
      if (target) return load(target);
    }
    return new Proxy({}, { get: (_target, key) => (key === '__esModule' ? true : key === 'default' ? 'stub' : String(key)) });
  };
  instance._compile(compiled, file);
  loaded.set(file, instance.exports);
  return instance.exports;
}

Object.assign(theme,load(path.join(UI,'theme/tokens.ts')).THEMES.ink);
stub('features/story/StageParticles.tsx',{StageParticles:()=>null});
const host = (name, extra = {}) => ({ [name]: props => ({ type: name, props: { ...extra, ...props } }) });
stub('theme/index.ts', { useTheme: () => ({ theme, themeIdForWorld: () => 0 }) });
stub('theme/ThemeContext.tsx', {
  useTheme: () => ({ theme, themeIdForWorld: () => 0 }),
  ThemeScope: props => ({ type: 'ThemeScope', props }),
  THEMES: [theme],
});
stub('components/typography.ts', { typeStyle: () => ({}) });
stub('components/a11y.ts', { useReducedMotion: () => true, useVerticalHitSlop: () => ({ top: 0, bottom: 0 }) });
stub('components/Button.tsx', host('Button'));
stub('components/ScreenShell.tsx', host('ScreenShell'));
stub('components/TextField.tsx', host('TextField'));
stub('components/StatusBanner.tsx', host('StatusBanner'));
stub('components/SegmentedControl.tsx', {
  SegmentedControl: props => ({
    type: 'View',
    props: {
      children: (props.options ?? []).map(option => ({
        type: 'Pressable',
        props: {
          testID: props.testID ? `${props.testID}.${option.value}` : undefined,
          onPress: () => props.onChange(option.value),
        },
      })),
    },
  }),
});
stub('components/SectionHeader.tsx', host('SectionHeader'));
stub('components/Card.tsx', host('Card'));
stub('features/story/SceneArt.tsx', host('SceneArt'));
stub('features/story/EndingView.tsx', host('EndingView'));
stub('features/story/StoryHeader.tsx', {
  StoryHeader: props => ({
    type: 'View',
    props: {
      children: [
        { type: 'Pressable', props: { testID: props.backTestID ?? 'story-back', onPress: props.onBack } },
        { type: 'Pressable', props: { testID: props.journalTestID ?? 'story-journal', onPress: props.onJournal } },
        { type: 'Pressable', props: { testID: props.moreTestID ?? 'story-more', onPress: props.onMore } },
      ],
    },
  }),
});
stub('features/harbor/QuayResponse.ts', {
  // Instant mode keeps preview fitting synchronous, including after keyboard resize.
  usePerformance:()=>({scale:0,cue(){}}),
  readResponse: async () => false,
  reportPage: () => {},
  setResponse: async () => {},
});
stub('features/harbor/useReadingAnchor.ts', { useReadingAnchor: () => ({ title: null, read: () => {} }) });

// ---------------------------------------------------------------- render
function renderComponent(fn, props) {
  current = fn.name || 'anonymous';
  hookIndex = 0;
  return fn(props);
}
function collect(element) {
  const nodes = [];
  const walk = node => {
    if (Array.isArray(node)) { node.forEach(walk); return; }
    if (!node || typeof node !== 'object' || !node.props) return;
    if (typeof node.type === 'function') { walk(renderComponent(node.type, node.props)); return; }
    nodes.push(node);
    walk(node.props.children);
    if (node.props.footer) walk(node.props.footer);
  };
  walk(element);
  return nodes;
}
const flush = async () => {
  for (let i = 0; i < 30; i += 1) await new Promise(resolve => setImmediate(resolve));
  const pending = frames;
  frames = [];
  pending.forEach(fn => fn());
};
const advance = ms => { clock += ms; };

// ---------------------------------------------------------------- offline story fixture
function storyPage() {
  const steps = [
    { candidateRef: 'c-inspect', methodId: 'inspect', title: '查票根', tradeoffs: '占 1 个号，掷骰定结果', availability: 'available', firstStepIntent: '查票根' },
    { candidateRef: 'c-ledger', methodId: 'profession', title: '具结调底账', tradeoffs: '占 1 个号，稳拿证据', availability: 'available', firstStepIntent: '具结调底账' },
  ];
  const previews = [
    {
      step: steps[0], choice: { decisionPoint: { stateVersion: 2 }, candidateRef: 'c-inspect' },
      adjudication: 'fixed', confirm: true, price: '占 1 个号',
      check: { diceCount: 2, dieSides: 6, difficulty: 4, probability: 0.75 },
    },
    {
      step: steps[1], choice: { decisionPoint: { stateVersion: 2 }, candidateRef: 'c-ledger' },
      adjudication: 'fixed', confirm: false, price: '占 1 个号',
    },
  ];
  return {
    version: 2,
    story: {
      role: '账房', stage: '票柜', scene: 'counter',
      identity: { role: 'clerk', talent: '字迹工整', attributes: '谨慎 2' },
      objective: '这一件怎么办？', opening: '柜台前排着人。', line: null, pressure: '封簿前时间不多。',
      remaining: 2, total: 5, end: null, clues: [], promise: null, epilogue: [],
    },
    steps, featuredRefs: ['c-inspect', 'c-ledger'], previews,
    previous: null, resume: null, recoveryOnly: false,
  };
}

function harborHarness() {
  hookState.clear();
  scrolls.length = 0;
  // Every harness owns fresh ports; a module cached by an earlier test would
  // keep answering with that test's session and page.
  loaded.clear();
  backHandlers.length = 0;
  frames = [];
  let page = storyPage();
  const commits = [];
  const scenes = [1, 2, 3, 4, 5].map(version => ({
    version, label: `第 ${version} 步`, text: `记录 ${version}`, changes: [],
  }));
  const historyCalls = { count: 0 };
  const historyQueue = [];
  const session = {
    async previewMove({ candidateRef, stateVersion }) {
      const found = page.previews.find(preview => preview.step.candidateRef === candidateRef);
      if (!found || stateVersion !== page.version) throw new Error('局面已变化，请重新选择。');
      return found;
    },
    async playTurn(options) { commits.push(options); },
    adventureHistory() {
      historyCalls.count += 1;
      return new Promise(resolve => historyQueue.push(resolve));
    },
    async resumePostProcessing() {},
    async rewind() { return { branchId: 'forked' }; },
  };
  stubs.set(path.join(ROOT, 'mobile/src/adventure.ts'), {
    adventureFeatures: { newRuns: true, expression: true, novelPilot: false },
    beginHarbor: async () => ({ campaignId: 'c', branchId: 'b' }),
    forkPoints:async()=>[],
    readAdventure: async () => page,
    roles: { clerk: { name: '账房' }, pilot: { name: '渡工' } },
  });
  stubs.set(path.join(ROOT, 'mobile/src/runtime.ts'), {
    createLocalSession: async () => session,
    exportCampaignSave: async () => ({ json: '{}' }),
    holdAuthoredOutbox: () => () => {},
    requestAuthoredOutbox: () => {},
  });
  stubs.set(path.join(ROOT, 'mobile/src/fileBridge.ts'), {
    createExportFile: async () => null,
    writeExportFile: async () => true,
  });
  stubs.set(path.join(ROOT, 'src/application/observability/startupTrace.ts'), { recordStartupEvent: () => {} });
  stubs.set(path.join(UI, 'navigation/types.ts'), {});
  const { HarborScreen } = load(path.join(UI, 'features/harbor/HarborScreen.tsx'));
  const render = () => collect(renderComponent(HarborScreen, { at: { campaignId: 'c', branchId: 'b' } }));
  const layoutNodes = () => render().filter(item => typeof item.props.onLayout === 'function');
  return {
    commits, scenes, render, scrolls, historyCalls,
    resolveNext(next) {
      const resolve = historyQueue.shift();
      assert.ok(resolve, 'no history read is waiting');
      resolve(next);
    },
    fireViewport(height, offsetY) {
      const node = render().find(item => typeof item.props.onLayout === 'function' && typeof item.props.onScroll === 'function');
      node.props.onLayout({ nativeEvent: { layout: { height } } });
      node.props.onScroll({ nativeEvent: { contentOffset: { y: offsetY } } });
    },
    fireColumn(y) {
      const node = layoutNodes().find(item => item.props.testID==='decision-column');
      node.props.onLayout({ nativeEvent: { layout: { y } } });
    },
    fireRow(testID, y, height) {
      const nodes = render();
      const index = nodes.findIndex(item => item.props.testID === testID);
      const before = nodes.slice(0, index).filter(item => typeof item.props.onLayout === 'function' && typeof item.props.onScroll !== 'function');
      before[before.length - 1].props.onLayout({ nativeEvent: { layout: { y, height } } });
    },
    /** First paint, then let the page read land. */
    async ready() { render(); await flush(); },
    setPage(next) { page = next; },
    node: testID => render().find(item => item.props.testID === testID),
    has: testID => render().some(item => item.props.testID === testID),
    async press(testID) {
      const nodes = render();
      const found = nodes.find(item => item.props.testID === testID);
      assert.ok(found, `missing control ${testID}; present: ${nodes.map(item => item.props.testID).filter(Boolean).join(',')}; text: ${nodes.filter(item => item.type === 'Text').map(item => JSON.stringify(item.props.children)).join(' | ').slice(0, 600)}`);
      found.props.onPress();
      await flush();
    },
    async type(testID, value) {
      const found = render().find(item => item.props.testID === testID);
      assert.ok(found, `missing field ${testID}`);
      found.props.onChangeText(value);
      await flush();
    },
    back() { backHandlers[backHandlers.length - 1](); },
  };
}

// ---------------------------------------------------------------- U02 / U03
test('U02 an expanded row can only be collapsed by its own title, never committed', async () => {
  const h = harborHarness();
  await h.ready();
  await h.press('move-inspect');
  assert.equal(h.commits.length, 0);
  assert.ok(h.has('harbor-confirm'));
  // Switching to a row that normally runs on one tap only moves the preview.
  await h.press('move-profession');
  assert.equal(h.commits.length, 0);
  assert.ok(h.has('harbor-confirm'));
  // Touching that same title again must close it, not execute it.
  await h.press('move-profession');
  assert.equal(h.commits.length, 0);
  assert.equal(h.has('harbor-confirm'), false);
});

test('U02 an ordinary direct row still runs on one tap when nothing is expanded', async () => {
  const h = harborHarness();
  await h.ready();
  await h.press('move-profession');
  assert.equal(h.commits.length, 1);
});

test('U02 only the separate confirm button commits, and not before it is armed', async () => {
  const h = harborHarness();
  await h.ready();
  await h.press('move-inspect');
  const confirm = h.node('harbor-confirm');
  confirm.props.onPress();
  await flush();
  assert.equal(h.commits.length, 0, 'a double tap through the opening tap must not commit');
  advance(400);
  h.node('harbor-confirm').props.onPress();
  await flush();
  assert.equal(h.commits.length, 1);
});

test('U02 a confirm that outlives its state version is refused', async () => {
  const h = harborHarness();
  await h.ready();
  await h.press('move-inspect');
  advance(400);
  h.setPage({ ...storyPage(), version: 3 });
  await h.ready();
  const confirm = h.node('harbor-confirm');
  if (confirm) confirm.props.onPress();
  await flush();
  assert.equal(h.commits.length, 0);
});

test('U03 a self-written candidate only opens a preview and never commits', async () => {
  const h = harborHarness();
  await h.ready();
  await h.press('quay-phrase');
  assert.equal(h.has('quay-words'), true, 'one tap on 自己写 opens the editor');
  await h.type('quay-words', 'abc');
  // Nothing matches, yet the story still lists what could be done instead.
  assert.ok(h.has('move-profession'));
  await h.press('move-profession');
  assert.equal(h.commits.length, 0, 'a candidate must never execute on the tap that inspects it');
  assert.ok(h.has('harbor-confirm'));
  const texts = h.render().filter(node => node.type === 'Text').map(node => node.props.children).flat();
  assert.ok(texts.some(text => typeof text === 'string' && text.includes('你的原话：abc')));
  assert.ok(texts.some(text => typeof text === 'string' && text.includes('将只做这一件：具结调底账')));
  // Rewriting the words invalidates the preview that was opened for the old ones.
  await h.type('quay-words', 'abcd');
  assert.equal(h.has('harbor-confirm'), false);
  assert.equal(h.commits.length, 0);
});

test('U03 a matching self-written phrase is previewed before it can run', async () => {
  const h = harborHarness();
  await h.ready();
  await h.press('quay-phrase');
  await h.type('quay-words', '查票根');
  await h.press('move-inspect');
  assert.equal(h.commits.length, 0);
  assert.ok(h.has('harbor-confirm'));
  advance(400);
  h.node('harbor-confirm').props.onPress();
  await flush();
  assert.equal(h.commits.length, 1);
});

// ---------------------------------------------------------------- U06
test('U06 the visible layer answers the system back first', async () => {
  const h = harborHarness();
  await h.ready();
  await h.press('move-inspect');
  assert.ok(h.has('harbor-confirm'));
  await h.press('story-journal');
  const hidden = h.render().find(node => node.props.pointerEvents === 'none');
  assert.ok(hidden, 'the layer under an overlay must not be touchable');
  assert.equal(hidden.props.importantForAccessibility, 'no-hide-descendants');
  assert.ok(h.render().some(node => node.props.accessibilityViewIsModal === true));
  h.back();
  await flush();
  assert.ok(h.has('harbor-confirm'), 'the first back closes the journal and keeps the preview');
  h.back();
  await flush();
  assert.equal(h.has('harbor-confirm'), false, 'the second back collapses the preview');
  assert.equal(h.commits.length, 0);
});

// ---------------------------------------------------------------- U05
test('U05 看完整记录 drops the single-decision focus in one tap', async () => {
  hookState.clear();
  const { JournalView } = load(path.join(UI, 'features/story/JournalView.tsx'));
  const page = storyPage();
  const scenes = [1, 2, 3, 4, 5].map(version => ({
    version, label: `第 ${version} 步`, text: `记录 ${version}`, changes: [],
  }));
  let focus = 4;
  const render = () => collect(renderComponent(JournalView, {
    page, tab: 'review', onTab() {}, onClose() {}, onPickMove() {}, onFork() {},
    onShowAll() { focus = undefined; }, canFork: true, busy: false, scenes,
    focusVersion: focus, onLoadHistory() {},
  }));
  const headers = () => render().filter(node => node.props.accessibilityRole === 'header').length;
  assert.equal(headers(), 1);
  const entire = render().find(node => node.props.testID === 'quay-entire');
  assert.ok(entire);
  entire.props.onPress();
  assert.equal(headers(), 5);
});

// ---------------------------------------------------------------- U07
test('U05 every visit to the review tab re-reads history and a late answer is dropped', async () => {
  const h = harborHarness();
  await h.ready();
  await h.press('story-journal');
  assert.equal(h.historyCalls.count, 0, 'opening on 人物 reads nothing');
  await h.press('journal-tabs.review');
  assert.equal(h.historyCalls.count, 1);
  await h.press('journal-tabs.people');
  await h.press('journal-tabs.review');
  assert.equal(h.historyCalls.count, 1, 'a read already in flight answers both visits');
  // The answer to the first read arrives after the story moved on.
  h.resolveNext([{ version: 1, label: '旧', text: '旧', changes: [] }]);
  await flush();
  assert.equal(h.historyCalls.count, 2, 'the newer visit is served by a fresh read');
  h.resolveNext([1, 2, 3].map(version => ({ version, label: `新${version}`, text: 'x', changes: [] })));
  await flush();
  // The story column behind the journal has a header of its own; only the
  // journal's decision rows are being judged here.
  const headers = h.render().filter(node => node.props.accessibilityRole === 'header').map(node => node.props.children);
  assert.equal(headers.includes('旧'), false, 'a late answer must never replace the newer read');
  assert.deepEqual(headers.slice(-3), ['新1', '新2', '新3']);
});

test('U05 a committed decision invalidates the cached review', async () => {
  const h = harborHarness();
  await h.ready();
  await h.press('story-journal');
  await h.press('journal-tabs.review');
  h.resolveNext([{ version: 1, label: '旧', text: '旧', changes: [] }]);
  await flush();
  await h.press('quay-back');
  await h.press('move-profession');
  assert.equal(h.commits.length, 1);
  await h.press('story-journal');
  await h.press('journal-tabs.review');
  assert.equal(h.historyCalls.count, 2, 'the review must be read again after a decision');
});

test('U07 the first screen gives the picture up on short windows and enlarged text', async () => {
  const heights = {};
  for (const [height, fontScale] of [[720, 1], [640, 1], [720, 1.3], [720, 2]]) {
    dims = { width: 360, height, fontScale };
    const h = harborHarness();
    await h.ready();
    heights[`${height}/${fontScale}`] = h.render().find(node => node.props.testID === 'story-art').props.height;
  }
  dims = { width: 360, height: 720, fontScale: 1 };
  // §3.1 authoritative normal stage ranges (replaces R2's implementation-locked 0.21xH cap).
  assert.ok(heights['720/1'] >= 188 && heights['720/1'] <= 205, `720/1 stage ${heights['720/1']}`);
  assert.ok(heights['640/1'] >= 140 && heights['640/1'] <= 156, `640/1 stage ${heights['640/1']}`);
  assert.ok(heights['720/1.3'] >= 132 && heights['720/1.3'] <= 150, `720/1.3 stage ${heights['720/1.3']}`);
  assert.equal(heights['720/2'], 68);
});

test('U07 an opened risk scrolls its own confirm button into reach without slicing the header', async () => {
  const h = harborHarness();
  await h.ready();
  await h.press('move-inspect');
  // The row fills the entire 1200 px viewport once its risk is open: align cleanly to its top (300) so neither title nor confirm is sliced.
  h.fireViewport(1200, 0);
  h.fireColumn(0);
  h.fireRow('move-inspect', 300, 1200);
  assert.ok(h.scrolls.length >= 1, 'opening a risk must bring its confirm button into view');
  assert.deepEqual(h.scrolls[h.scrolls.length - 1], { y: 300, animated: false });
  // A card taller than the viewport prioritizes its top header (top - 12 = 288) instead of slicing the title off.
  h.fireRow('move-inspect', 300, 1400);
  assert.deepEqual(h.scrolls[h.scrolls.length - 1], { y: 288, animated: false });
  // A row that already fits is left where the player is reading.
  const before = h.scrolls.length;
  h.fireRow('move-inspect', 100, 200);
  assert.equal(h.scrolls.length, before);
});

test('U07 an open preview is fitted again when the keyboard closes', async () => {
  const h = harborHarness();
  await h.ready();
  await h.press('quay-phrase');
  await h.type('quay-words', 'abc');
  await h.press('move-profession');
  assert.ok(h.has('harbor-confirm'));
  // The keyboard is up, so the window is short and the picture above the rows
  // is small: the open row is measured against that layout.
  dims = { width: 360, height: 440, fontScale: 1 };
  h.fireViewport(560, 0);
  h.fireColumn(200);
  h.fireRow('move-profession', 300, 900);
  await flush();
  await flush();
  const fitted = h.scrolls.length;
  assert.ok(fitted >= 1, 'opening the preview fits it against the keyboard-up layout');
  // The keyboard closes: the window grows, the picture grows with it, and
  // everything below the picture moves down. The open row must be fitted again,
  // or its own confirm button stays just below the fold.
  dims = { width: 360, height: 720, fontScale: 1 };
  h.fireViewport(1124, 0);
  await flush();
  await flush();
  assert.ok(h.scrolls.length > fitted, 'a window height change must fit the open row again');
  assert.deepEqual(h.scrolls[h.scrolls.length - 1], { y: 292, animated: false });
  dims = { width: 360, height: 720, fontScale: 1 };
});

test('U07 a self-written candidate is fitted from where the editor block really sits', async () => {
  const h = harborHarness();
  await h.ready();
  await h.press('quay-phrase');
  await h.type('quay-words', 'abc');
  await h.press('move-profession');
  assert.ok(h.has('harbor-confirm'));
  h.fireViewport(1124, 0);
  h.fireColumn(200);
  // The candidate rows live inside the editor block, which starts 600 px down the
  // column; the row's own layout is measured from that block, not from the column.
  const block = h.render().find(item => item.props.testID === 'quay-editor-block');
  assert.ok(block, 'the editor block must be measurable');
  block.props.onLayout({ nativeEvent: { layout: { y: 600, height: 900 } } });
  h.fireRow('move-profession', 100, 900);
  // bottom = 200 + 600 + 100 + 900 = 1800 on a 1124 px viewport -> 1800 - 1124 + 16 = 692.
  assert.deepEqual(h.scrolls[h.scrolls.length - 1], { y: 692, animated: false });
});

test('U07 the dice-formula toggle is at least 48 dp on both sides', () => {
  hookState.clear();
  const { DiceResult } = load(path.join(UI, 'features/story/DiceResult.tsx'));
  const nodes = collect(renderComponent(DiceResult, {
    dice: { rolls: [5, 5], highest: 5, difficulty: 4, diceCount: 2, dieSides: 6, grade: 'success' },
  }));
  const toggle = nodes.find(node => node.props.accessibilityLabel === '看骰式');
  assert.ok(toggle, 'the toggle is rendered');
  const style = Array.isArray(toggle.props.style) ? Object.assign({}, ...toggle.props.style) : toggle.props.style;
  assert.ok(style.minWidth >= 48, `width floor is ${style.minWidth}`);
  assert.ok(style.minHeight >= 48, `height floor is ${style.minHeight}`);
});

test('U07 an expanded row tells a screen reader that touching it only closes it', () => {
  hookState.clear();
  const { ChoiceRow } = load(path.join(UI, 'features/story/ChoiceList.tsx'));
  const label = props => collect(renderComponent(ChoiceRow, { testID: 'row', title: '查票根', cost: '占 1 个号', onPress() {}, ...props }))
    .find(node => node.props.testID === 'row').props.accessibilityLabel;
  assert.ok(label({ mode: 'preview', marker: '掷骰' }).includes('点按展开，尚未执行'));
  assert.ok(label({ mode: 'direct' }).includes('点按即执行'));
  assert.ok(label({ mode: 'direct', expanded: true }).includes('点按收起，尚未执行'));
});

// ---------------------------------------------------------------- U04
test('U04 the online editor survives the keyboard in both turn kinds and both layouts', async () => {
  let contextualChoices = [];
  const playStubs = {
    'features/play/encounter/EncounterHud.tsx':host('EncounterHud'),
    'features/play/encounter/CombatActions.tsx':host('CombatActions'),
    'features/play/CampaignProgressCard.tsx': { CampaignProgressCard: host('CampaignProgressCard').CampaignProgressCard, useCampaignProgress: () => null },
    'features/play/NarrativeFeed.tsx': { NarrativeFeed: host('NarrativeFeed').NarrativeFeed },
    'features/play/PlayHeader.tsx': { PlayHeader: host('PlayHeader').PlayHeader },
    'features/play/panels/GameInfoPanel.tsx': { GameInfoPanel: host('GameInfoPanel').GameInfoPanel },
    'features/play/panels/PlayPanel.tsx': { PlayPanel: host('PlayPanel').PlayPanel },
    'features/play/hooks/useContextualActions.ts': { useContextualActions: () => contextualChoices },
    'features/play/types.ts': {},
  };
  for (const [relative, exports] of Object.entries(playStubs)) stub(relative, exports);
  let encounter = null;
  let submitted = 0;
  stubs.set(path.join(UI, 'features/play/hooks/usePlayController.ts'), {
    usePlayController: () => ({
      projection: { campaignStatus: 'active', stateVersion: 2 }, intent: '', busy: false, turns: [],
      sceneEncounterOptions: [], encounter,
      guidance: { decisionPoint: { stateVersion: 2 }, steps: [
        { candidateRef: 'g-inspect', methodId: 'inspect', title: '查票根', tradeoffs: '占 1 个号', availability: 'available', firstStepIntent: '查票根' },
      ] },
      decision: null, recovery: null,
      clarifyIntent: null, setIntent() {}, onChangeIntent() {}, submit() { submitted += 1; }, partyCall() {},
      encounterCall() {}, setError() {}, setNotice() {}, combat: { requestId: () => 'r' } }),
  });
  stubs.set(path.join(ROOT, 'src/application/campaign/actionAvailability.ts'), { canSubmitCampaignAction: () => true });
  loaded.clear();
  const { PlayScreen } = load(path.join(UI, 'screens/PlayScreen.tsx'));
  const render = () => collect(renderComponent(PlayScreen, {}));
  const count = () => {
    const nodes = render();
    return {
      input: nodes.filter(node => node.props.testID === 'play-composer').length,
      submit: nodes.filter(node => node.props.testID === 'play-submit').length,
    };
  };
  const ids = () => render().map(node => node.props.testID).filter(Boolean);
  for (const [height, fontScale] of [[720, 1], [640, 2]]) {
    for (const conflict of [false, true]) {
      hookState.clear();
      submitted = 0;
      dims = { width: 360, height, fontScale };
      encounter = conflict ? { status: 'active', actors: [] } : null;
      contextualChoices = conflict ? [{ id: 'act-1', kind: 'act', label: '还击', intent: '还击' }] : [];
      if (!conflict) {
        assert.ok(ids().includes('guidance-step-g-inspect'), 'suggestions are shown before writing');
        const write = collect(renderComponent(PlayScreen, {})).find(node => node.props.testID === 'play-write');
        assert.ok(write, 'the way into the editor is offered');
        write.props.onPress();
        assert.ok(!ids().includes('guidance-step-g-inspect'), 'while writing the editor is the whole action area');
      } else {
        assert.ok(ids().includes('story-choice-act-1'), 'legal moves are listed before typing');
      }
      assert.deepEqual(count(), { input: 1, submit: 1 });
      keyboardListeners.keyboardDidShow();
      assert.deepEqual(count(), { input: 1, submit: 1 }, `keyboard up at ${height}/${fontScale}/conflict=${conflict}`);
      if (conflict) assert.ok(!ids().includes('story-choice-act-1'), 'legal moves step aside for the field while the keyboard is up');
      keyboardListeners.keyboardDidHide();
      assert.deepEqual(count(), { input: 1, submit: 1 });
      if (conflict) assert.ok(ids().includes('story-choice-act-1'), 'legal moves return when the keyboard goes away');
    }
  }
  // Submitting from the editor puts the suggestions back in one tap, without
  // making the player press 「先不写了」 first.
  hookState.clear();
  dims = { width: 360, height: 720, fontScale: 1 };
  encounter = null;
  contextualChoices = [];
  const write = collect(renderComponent(PlayScreen, {})).find(node => node.props.testID === 'play-write');
  write.props.onPress();
  const submit = collect(renderComponent(PlayScreen, {})).find(node => node.props.testID === 'play-submit');
  submit.props.onPress();
  assert.equal(submitted, 1);
  assert.ok(ids().includes('guidance-step-g-inspect'), 'the suggestions are back after submitting');
  assert.equal(ids().includes('play-composer'), false, 'the editor closes when the turn is submitted');

  // V2: a separate dock owns the editor (so 360x720
  // turns are never squeezed behind a fixed bottom pane), PlayHeader compacts
  // while the keyboard is up, and play-composer sits immediately above submit
  // with minLines=1 on keyboard show.
  hookState.clear();
  dims = { width: 360, height: 720, fontScale: 1 };
  const initialNodes = render();
  const feed = initialNodes.find(node => node.type === 'NarrativeFeed');
  assert.ok(feed && feed.props.footer && initialNodes.some(n=>n.props.testID==='play-dock'), 'feed and decision dock remain independently available');
  assert.equal(feed.props.pinEnd, false, 'normal reading does not force scrollToEnd past the latest turn');
  const writeBtn = initialNodes.find(node => node.props.testID === 'play-write');
  writeBtn.props.onPress();
  const editNodes = render();
  assert.equal(editNodes.find(node => node.type === 'NarrativeFeed').props.pinEnd, true, 'writing pins editor into view');
  assert.equal(editNodes.find(node => node.type === 'PlayHeader').props.compact, false, 'header stays full before keyboard opens');
  const composerIdx = editNodes.findIndex(node => node.props.testID === 'play-composer');
  const submitIdx = editNodes.findIndex(node => node.props.testID === 'play-submit');
  assert.ok(composerIdx >= 0 && submitIdx > composerIdx, 'composer precedes submit button');
  assert.equal(editNodes[composerIdx].props.minLines, 2);
  keyboardListeners.keyboardDidShow();
  const kbNodes = render();
  assert.equal(kbNodes.find(node => node.type === 'PlayHeader').props.compact, true, 'header compacts while keyboard is up');
  assert.equal(kbNodes.find(node => node.props.testID === 'play-composer').props.minLines, 1, 'composer shrinks minLines while keyboard is up');
  Date.now = realNow;
});

// ---------------------------------------------------------------- R2-2
test('R2-2 LibraryScreen keeps empty-state import buttons reachable when an error banner is shown', async () => {
  hookState.clear();
  loaded.clear();
  const reactNavOrig = { useNavigation: () => navigation, useRoute: () => ({ params: {} }), useFocusEffect: fn => fn() };
  stubs.set(path.join(UI, 'state/AppSessionContext.tsx'), {
    useAppSession: () => ({ profile: { id: 'p1', name: 'mock', model: 'm', endpoint: 'http://127.0.0.1/v1', keyRef: 'k' }, profileError: null, error: 'stale global error', setError() {} }),
  });
  stubs.set(path.join(UI, 'components/EmptyState.tsx'), {
    EmptyState: props => ({ type: 'EmptyState', props: { ...props, children: props.action } }),
  });
  stubs.set(path.join(UI, 'components/Header.tsx'), host('Header'));
  stubs.set(path.join(UI, 'features/library/ProjectActionsMenu.tsx'), host('ProjectActionsMenu'));
  stubs.set(path.join(UI, 'features/library/ProjectCard.tsx'), host('ProjectCard'));
  stubs.set(path.join(UI, 'features/library/DeleteProjectDialog.tsx'), host('DeleteProjectDialog'));
  stubs.set(path.join(ROOT, 'mobile/src/projectLibraryRefresh.ts'), {
    createLibraryRefreshController: opts => ({
      refreshFull: async () => { opts.onError(new Error('读取失败')); },
      focus: async () => { opts.onError(new Error('读取失败')); },
      blur: () => {},
    }),
    refreshLibraryFull: async () => [],
  });
  stubs.set(path.join(ROOT, 'mobile/src/buildTasks.ts'), { listOpenBuildTasks: async () => [] });
  stubs.set(path.join(ROOT, 'mobile/src/buildWatchdog.ts'), { recoverBuildTasks: async () => {}, startOrResumeBuild: async () => {} });
  stubs.set(path.join(ROOT, 'mobile/src/projectLibrary.ts'), {
    refreshProjectBuildStatusFast: async () => [],
    filterProjects: items => items,
    getWorldTitle: async () => null,
  });
  stubs.set(path.join(ROOT, 'mobile/src/projectDeletion.ts'), {
    deleteProjectNow: async () => {},
    findActiveProjectRuns: async () => [],
    stopAndDeleteProject: async () => {},
  });
  stubs.set(path.join(ROOT, 'mobile/src/sourceImport.ts'), { importNovelUnified: async () => ({}) });
  stubs.set(path.join(ROOT, 'mobile/src/runtime.ts'), { importPortableWorldPackageFile: async () => ({}) });
  stubs.set(path.join(ROOT, 'mobile/src/fileBridge.ts'), { pickNovelFile: async () => null, pickTextRef: async () => null });
  stubs.set(path.join(ROOT, 'mobile/src/version.json'), { versionName: 'V1.3.1' });

  // Inject RefreshControl into reactNative stub and useFocusEffect into @react-navigation/native.
  reactNative.RefreshControl = 'RefreshControl';
  const libraryPath = path.join(UI, 'screens/LibraryScreen.tsx');
  const source = fs.readFileSync(libraryPath, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  const inst = new Module(libraryPath, module);
  inst.filename = libraryPath;
  inst.paths = Module._nodeModulePaths(path.dirname(libraryPath));
  inst.require = req => {
    if (req === 'react') return React;
    if (req === 'react/jsx-runtime') return { jsx, jsxs: jsx, Fragment: 'Fragment' };
    if (req === 'react-native') return reactNative;
    if (req === '@react-navigation/native') return reactNavOrig;
    if (req.endsWith('version.json')) return { versionName: 'V1.3.1' };
    if (req.startsWith('.')) {
      const target = resolve(path.dirname(libraryPath), req);
      if (target) return load(target);
    }
    return {};
  };
  inst._compile(compiled, libraryPath);
  const { LibraryScreen } = inst.exports;
  const renderLib = () => collect(renderComponent(LibraryScreen, {}));
  renderLib();
  await flush();
  const nodes = renderLib();
  const ids = nodes.map(node => node.props.testID).filter(Boolean);
  assert.ok(nodes.some(node => node.type === 'StatusBanner' && node.props.message === '读取失败'), 'local library error is shown');
  assert.ok(!nodes.some(node => node.type === 'StatusBanner' && node.props.message === 'stale global error'), 'global session error does not leak into LibraryScreen');
  assert.ok(ids.includes('library-import-novel'), 'import novel button stays visible even when an error banner is shown');
  assert.ok(ids.includes('library-import-package'), 'import world package button stays visible even when an error banner is shown');
  const banner = nodes.find(node => node.type === 'StatusBanner' && node.props.tone === 'error');
  assert.ok(banner?.props.action, 'error banner provides a dismiss action');
  banner.props.action.props.onPress();
  const afterDismiss = renderLib();
  assert.equal(afterDismiss.some(node => node.type === 'StatusBanner' && node.props.tone === 'error'), false, 'dismissing clears the error banner');
});

test('R2-2 AllProgressScreen translates missing-world save error into Chinese without polluting global session error', async () => {
  hookState.clear();
  loaded.clear();
  let globalErrorWrites = 0;
  stubs.set(path.join(UI, 'state/AppSessionContext.tsx'), {
    useAppSession: () => ({ error: null, setError() { globalErrorWrites += 1; } }),
  });
  stubs.set(path.join(UI, 'components/Header.tsx'), host('Header'));
  stubs.set(path.join(UI, 'features/campaigns/types.ts'), { mainBranchIdOf: id => `${id}-main` });
  stubs.set(path.join(ROOT, 'mobile/src/runtime.ts'), {
    createReadOnlySession: async () => ({ listCampaigns: async () => [], listBranches: async () => [], isAuthoredBranch: async () => false }),
    importCampaignSave: async () => { throw new Error('Missing dependency: world w is not present on this device. Import the matching world package first.'); },
  });
  stubs.set(path.join(ROOT, 'mobile/src/fileBridge.ts'), { pickNovelFile: async () => ({ uri: 'u', name: 'replay.json', bytes: new Uint8Array([123, 125]) }) });
  stubs.set(path.join(ROOT, 'mobile/src/textDecode.ts'), { decodeUtf8: () => '{}' });

  const allProgressPath = path.join(UI, 'screens/AllProgressScreen.tsx');
  const source = fs.readFileSync(allProgressPath, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  const inst = new Module(allProgressPath, module);
  inst.filename = allProgressPath;
  inst.paths = Module._nodeModulePaths(path.dirname(allProgressPath));
  inst.require = req => {
    if (req === 'react') return React;
    if (req === 'react/jsx-runtime') return { jsx, jsxs: jsx, Fragment: 'Fragment' };
    if (req === 'react-native') return reactNative;
    if (req === '@react-navigation/native') return { useNavigation: () => navigation, useFocusEffect: fn => fn() };
    if (req.startsWith('.')) {
      const target = resolve(path.dirname(allProgressPath), req);
      if (target) return load(target);
    }
    return {};
  };
  inst._compile(compiled, allProgressPath);
  const { AllProgressScreen } = inst.exports;
  const renderProg = () => collect(renderComponent(AllProgressScreen, {}));
  renderProg();
  await flush();
  const importBtn = renderProg().find(node => node.props.testID === 'campaign-import-save');
  assert.ok(importBtn);
  importBtn.props.onPress();
  await flush();
  const nodes = renderProg();
  const errBanner = nodes.find(node => node.type === 'StatusBanner' && node.props.tone === 'error');
  assert.ok(errBanner, 'missing-world error is shown locally');
  assert.ok(errBanner.props.message.includes('书库 → 导入世界包（不需要模型）'), `expected Chinese guidance, got: ${errBanner.props.message}`);
  assert.equal(globalErrorWrites, 0, 'AllProgressScreen must not write to global AppSessionContext error');
});
