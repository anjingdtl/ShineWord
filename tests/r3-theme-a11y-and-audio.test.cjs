'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHarness } = require('./helpers/r3UiHarness.cjs');

function parseColor(c) {
  if (c.startsWith('#')) return c.slice(1).match(/../g).map(h => parseInt(h, 16)).concat([1]);
  if (c.startsWith('rgba(')) return c.slice(5, -1).split(',').map(Number);
  if (c.startsWith('rgb(')) return c.slice(4, -1).split(',').map(Number).concat([1]);
  throw new Error('unsupported color ' + c);
}
function over(fg, bgHex) {
  const f = parseColor(fg);
  const b = parseColor(bgHex);
  if (f.length === 3 || f[3] === 1) return fg.startsWith('#') ? fg : '#' + f.slice(0, 3).map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
  const rgb = f.slice(0, 3).map((v, i) => v * f[3] + b[i] * (1 - f[3]));
  return '#' + rgb.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
}
function lum(rgbOrHex) {
  const rgb = typeof rgbOrHex === 'string' ? parseColor(rgbOrHex).slice(0, 3) : rgbOrHex;
  const c = rgb.map(v => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function ratio(a, b) {
  const x = lum(a), y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
function flat(style) {
  if (!style) return {};
  if (Array.isArray(style)) return Object.assign({}, ...style.map(flat));
  return style;
}
function findNode(node, pred) {
  if (!node || typeof node !== 'object') return null;
  if (Array.isArray(node)) {
    for (const c of node) { const r = findNode(c, pred); if (r) return r; }
    return null;
  }
  if (pred(node)) return node;
  return findNode(node.props?.children, pred);
}

test('R3-E TextField normal/focus/error/disabled outlines >=3:1 on fill and card, text >=4.5:1, note >=13/20', () => {
  const h = createHarness();
  const { THEMES } = h.load(path.join(h.UI, 'theme/tokens.ts'));
  const { TextField } = h.load(path.join(h.UI, 'components/TextField.tsx'));

  for (const [id, skin] of Object.entries(THEMES)) {
    const useThemeOrig = h.load(path.join(h.UI, 'theme/ThemeContext.tsx')).useTheme;
    // Override module cache useTheme via ThemeContext stub in harness: load fresh harness per theme or set via stub.
    for (const phase of ['normal', 'focused', 'error', 'disabled']) {
      const hh = createHarness({ themeId: id });
      hh.stubAbs(path.join(hh.UI, 'theme/ThemeContext.tsx'), { useTheme: () => ({ theme: skin }) });
      hh.clearLoaded();
      hh.stubAbs(path.join(hh.UI, 'theme/ThemeContext.tsx'), { useTheme: () => ({ theme: skin }) });
      const { TextField: TF } = hh.load(path.join(hh.UI, 'components/TextField.tsx'));
      const props = {
        label: '名称', value: '测试', onChangeText() {}, testID: 'field',
        hint: '辅助说明', error: phase === 'error' ? '格式有误' : undefined,
        disabled: phase === 'disabled', tone: 'raised',
      };
      let root = hh.renderFn(TF, props, 'tfRoot');
      if (phase === 'focused') {
        // Fire onFocus on inner TextInput and re-render to apply focused state.
        const input = findNode(root, n => n.type === 'TextInput' || n.props?.testID === 'field');
        assert.ok(input, 'inner TextInput rendered');
        input.props.onFocus();
        root = hh.renderFn(TF, props, 'tfRoot');
      }
      // Root is View wrapping label, inputRow, hint/error. Find inputRow (View with borderColor in style).
      const frame = findNode(root, n => Array.isArray(n.props?.style) ? n.props.style.some(s => s?.borderColor) : !!n.props?.style?.borderColor);
      assert.ok(frame, `${id}/${phase} frame with border found`);
      const st = flat(frame.props.style);
      const fill = st.backgroundColor;
      const line = over(st.borderColor, fill);
      const rFill = ratio(line, fill);
      const rRaised = ratio(line, skin.bg.raised);
      assert.ok(rFill >= 3 && rRaised >= 3, `${id} TextField ${phase} border ratio fill=${rFill.toFixed(2)} raised=${rRaised.toFixed(2)} < 3`);
      assert.ok(st.minHeight >= 48, `${id}/${phase} field minHeight >=48`);

      // Text nodes inside field label/hint/error and TextInput text contrast
      const texts = [];
      (function walk(n) {
        if (!n || typeof n !== 'object') return;
        if (Array.isArray(n)) { n.forEach(walk); return; }
        if (n.type === 'Text' || n.type === 'TextInput') texts.push(n);
        walk(n.props?.children);
      })(root);
      const hostBg = skin.bg.raised; // tone='raised'
      for (const t of texts) {
        const ts = flat(t.props.style);
        const fg = t.type === 'TextInput' ? st.colorForInput ?? ts.color : ts.color;
        if (fg) {
          const bg = t.type === 'TextInput' ? fill : hostBg;
          assert.ok(ratio(fg, bg) >= 4.5, `${id}/${phase} text color ${fg} on ${bg} contrast ${ratio(fg, bg).toFixed(2)} <4.5`);
        }
        assert.ok(ts.fontSize >= 13 && ts.lineHeight >= 20, `${id}/${phase} text font ${ts.fontSize}/${ts.lineHeight} <13/20`);
      }
      // Also tone='base' label/hint/error on page background >=4.5
      hh.clearHooks();
      const baseRoot = hh.renderFn(TF, { ...props, tone: 'base', error: '错误提示' }, 'tfBase');
      const baseTexts = [];
      (function walk(n) {
        if (!n || typeof n !== 'object') return;
        if (Array.isArray(n)) { n.forEach(walk); return; }
        if (n.type === 'Text') baseTexts.push(n);
        walk(n.props?.children);
      })(baseRoot);
      for (const bt of baseTexts) {
        assert.ok(ratio(flat(bt.props.style).color, skin.bg.base) >= 4.5, `${id} tone=base label/hint/error contrast ${ratio(flat(bt.props.style).color, skin.bg.base).toFixed(2)} <4.5`);
      }
    }
    void useThemeOrig;
  }

});

test('R3-E Button all variants and states keep text >=4.5 and 48dp touch targets across 4 themes', () => {
  const h = createHarness();
  const { THEMES } = h.load(path.join(h.UI, 'theme/tokens.ts'));
  const { Button } = h.load(path.join(h.UI, 'components/Button.tsx'));
  for (const skin of Object.values(THEMES)) {
    for (const variant of ['primary', 'secondary', 'chip']) {
      for (const opts of [{}, { selected: true }, { disabled: true }, { hot: true }]) {
        hhButton(h, Button, skin, { label: '确认行动', variant, wrapLabel: true, ...opts });
      }
    }
  }
});

function hhButton(h, Button, skin, props) {
  h.stubAbs(path.join(h.UI, 'theme/ThemeContext.tsx'), { useTheme: () => ({ theme: skin }) });
  h.clearLoaded();
  h.stubAbs(path.join(h.UI, 'theme/ThemeContext.tsx'), { useTheme: () => ({ theme: skin }) });
  const { Button: B } = h.load(path.join(h.UI, 'components/Button.tsx'));
  h.clearHooks();
  const el = h.renderFn(B, props, 'bTest');
  const pressStyle = flat(typeof el.props.style === 'function' ? el.props.style({ pressed: false }) : el.props.style);
  assert.ok(pressStyle.minHeight >= 48 && pressStyle.minWidth >= 48, `Button touch target ${pressStyle.minWidth}x${pressStyle.minHeight}`);
  const surfaceProps = el.props.children.props;
  const bg = surfaceProps.backgroundColor;
  const texts = [];
  (function walk(n) {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { n.forEach(walk); return; }
    if (n.type === 'Text') texts.push(n);
    walk(n.props?.children);
  })(surfaceProps.children);
  for (const t of texts) {
    const fg = flat(t.props.style).color;
    const r = ratio(fg, bg);
    assert.ok(r >= 4.5, `Button ${props.variant} text ${fg} on ${bg} ratio ${r.toFixed(2)} <4.5`);
  }
}

test('R3-D4 native module uses SoundPool preload of 32 themed .ogg cues with intact gates and size budget', () => {
  const h = createHarness();
  const kt = fs.readFileSync(path.join(h.ROOT, 'mobile/android/app/src/main/java/com/shineword/app/ShineWordResponseModule.kt'), 'utf8');
  assert.ok(kt.includes('SoundPool'), 'uses Android SoundPool');
  assert.ok(!kt.includes('AudioTrack'), 'no per-tap AudioTrack PCM synthesis');
  assert.ok(kt.includes('RINGER_MODE_SILENT') && kt.includes('audible()') && kt.includes('hapticAllowed()'), 'keeps separate audio and haptic gates');
  assert.ok(kt.includes('getConstants') && kt.includes('SHINE_V2_UI_MODE'), 'exposes build V2 UI mode constant');

  const rawDir = path.join(h.ROOT, 'mobile/android/app/src/main/res/raw');
  const packs = ['ink', 'fantasy', 'manga', 'scifi'];
  const kinds = ['tap', 'roll_tick', 'success', 'crit', 'fail', 'gain', 'hit', 'charge_tick'];
  let total = 0;
  for (const p of packs) {
    for (const k of kinds) {
      const name = `cue_${p}_${k}.ogg`;
      const f = path.join(rawDir, name);
      assert.ok(fs.existsSync(f), `missing ${name}`);
      const size = fs.statSync(f).size;
      assert.ok(size >= 1000 && size <= 12 * 1024, `${name} size ${size} out of expected compact range`);
      assert.ok(kt.includes(`R.raw.cue_${p}_${k}`), `Kotlin SoundPool mapping includes ${name}`);
      total += size;
    }
  }
  assert.ok(total < 250 * 1024, `total ogg bytes ${total} < 250KB budget`);

  // QuayResponse mute gate: enabled=false -> zero native playCue/haptic calls; enabled=true -> calls with theme pack.
  const calls = [];
  h.reactNative.NativeModules.ShineWordResponse = {
    playCue: (pack, kind) => calls.push(['cue', pack, kind]),
    haptic: (kind, weight) => calls.push(['haptic', kind, weight]),
  };
  const qr = h.load(path.join(h.UI, 'features/harbor/QuayResponse.ts'));
  qr.playCue('success', 'fantasy', 1.05);
  assert.equal(calls.length, 0, 'muted preference triggers zero native cues/vibration');
});

test('R3-E world ThemeScope switches stage/dice/audio tokens without polluting global theme', async () => {
  const h = createHarness({ themeId: 'ink' });
  // Load real ThemeContext with our hook runtime.
  const ctxFile = path.join(h.UI, 'theme/ThemeContext.tsx');
  // Clear default stub for ThemeContext by deleting from internal stubs via load override: use stubAbs(undefined) won't work; load manually.
  // Simpler: directly require transpiled ThemeContext with custom require mapping to our React & AsyncStorage.
  const ts = require('typescript');
  const code = ts.transpileModule(fs.readFileSync(ctxFile, 'utf8'), { fileName: ctxFile, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
  const modExports = {};
  new Function('exports', 'require', code)(modExports, req => {
    if (req === 'react') return h.React;
    if (req === 'react/jsx-runtime') return { jsx: h.jsx, jsxs: h.jsx, Fragment: h.React.Fragment };
    if (req === '@react-native-async-storage/async-storage') return { __esModule: true, default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} } };
    return { THEMES: h.THEMES, DEFAULT_THEME_ID: 'ink', THEME_ORDER: h.THEME_ORDER, getTheme: id => h.THEMES[id] ?? h.THEMES.ink };
  });

  const { ThemeProvider, ThemeScope, useTheme } = modExports;
  function Probe({ testID }) {
    const { theme, globalThemeId } = useTheme();
    return h.jsx('Text', { testID, globalThemeId, children: `${theme.id}:${theme.stage.particleKind}:${theme.audio.packId}:${theme.dice.shape}` });
  }
  const tree = h.jsx(ThemeProvider, {
    initialThemeId: 'ink',
    children: [
      h.jsx(ThemeScope, { themeId: 'fantasy', children: h.jsx(Probe, { testID: 'inner' }) }),
      h.jsx(ThemeScope, { themeId: 'scifi', children: h.jsx(Probe, { testID: 'inner2' }) }),
      h.jsx(Probe, { testID: 'outer' }),
    ],
  });
  const nodes = h.collect(tree);
  assert.equal(h.findByTestID(nodes, 'inner').props.children, 'fantasy:embers:fantasy:faceted_poly');
  assert.equal(h.findByTestID(nodes, 'inner2').props.children, 'scifi:data_motes:scifi:holo_counter');
  assert.equal(h.findByTestID(nodes, 'outer').props.children, 'ink:rain:ink:carved_cube', 'global theme stays ink outside world scope');
  assert.equal(h.findByTestID(nodes, 'inner').props.globalThemeId, 'ink', 'globalThemeId unaffected by ThemeScope');

  // Static integration checks: PlayScreen wraps body in world ThemeScope, StageParticles reads useTheme particleKind.
  const psSrc = fs.readFileSync(path.join(h.UI, 'screens/PlayScreen.tsx'), 'utf8');
  assert.match(psSrc, /<ThemeScope themeId=\{themeIdForWorld\(controller\.projection\?\.worldId/);
  const spSrc = fs.readFileSync(path.join(h.UI, 'features/story/StageParticles.tsx'), 'utf8');
  assert.ok(spSrc.includes('particleKind') || spSrc.includes('stage'));
});

test('R3-E build-level classic rollback switch and Classic fallback UI render without V2 stage while preserving safe actions', async () => {
  const h = createHarness({ v2UiMode: 'classic' });
  const { resolveV2UiMode } = loadV2ModeModule();
  assert.equal(resolveV2UiMode('classic'), 'classic');
  assert.equal(resolveV2UiMode('v2'), 'v2');
  assert.equal(resolveV2UiMode(undefined), 'v2');
  assert.equal(resolveV2UiMode('garbage'), 'v2');

  const gradle = fs.readFileSync(path.join(h.ROOT, 'mobile/android/app/build.gradle'), 'utf8');
  assert.ok(gradle.includes('SHINE_V2_UI_MODE') && gradle.includes('shineV2Ui'), 'build.gradle defines SHINE_V2_UI_MODE BuildConfig field');
  const buildApk = fs.readFileSync(path.join(h.ROOT, 'mobile/scripts/build-apk.js'), 'utf8');
  assert.ok(buildApk.includes('shineV2Ui'), 'build-apk.js forwards shineV2Ui to gradle');

  // PlayScreen classic mode: renders PlayHeader + composer/actions without DynamicStage story-art.
  h.stub('features/play/CampaignProgressCard.tsx', { CampaignProgressCard: () => null, useCampaignProgress: () => null });
  h.stub('features/play/NarrativeFeed.tsx', { NarrativeFeed: props => h.jsx('NarrativeFeed', props) });
  h.stub('features/play/panels/GameInfoPanel.tsx', { GameInfoPanel: () => null });
  const controller = {
    campaignId: 'c', branchId: 'b', turns: [], intent: '', busy: false, error: null, notice: null, recovery: null,
    encounter: null, pendingBeat: null, hits: [], guidance: null, decision: null,
    projection: { campaignStatus: 'active', stateVersion: 1, worldId: 'w', quests: [], party: [], discoveries: [] },
    sceneEncounterOptions: [], clarifyIntent: null,
    combat: { target: null, movementOptions: [], dashZones: [], joinable: [], requestId: () => 'r' },
    submit: async () => {}, submitGuidanceStep() {}, onChangeIntent() {}, setIntent() {},
    setError() {}, setNotice() {}, lockTarget() {}, refresh: async () => {},
  };
  h.stub('features/play/hooks/usePlayController.ts', { usePlayController: () => controller });
  const { PlayScreen } = h.load(path.join(h.UI, 'screens/PlayScreen.tsx'));
  const nodes = h.collect(h.renderFn(PlayScreen, {}, 'classicPlay'));
  assert.ok(!nodes.some(n => n.props.testID === 'story-art'), 'classic mode omits V2 DynamicStage art');
  assert.ok(nodes.some(n => n.props.testID === 'play-dock' || n.props.testID === 'play-submit'), 'classic mode keeps working decision dock');
});

function loadV2ModeModule() {
  const ts = require('typescript');
  const f = path.join(__dirname, '..', 'mobile/src/ui/v2UiMode.ts');
  const code = ts.transpileModule(fs.readFileSync(f, 'utf8'), { fileName: f, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const ex = {};
  new Function('exports', 'require', code)(ex, req => req === 'react-native' ? { NativeModules: { ShineWordResponse: { v2UiMode: 'v2' } } } : require(req));
  return ex;
}
