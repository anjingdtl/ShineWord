const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
function load(path) {
  const code = ts.transpileModule(fs.readFileSync('mobile/src/ui/' + path + '.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  new Function('exports', 'require', code)(exports, () => ({ Platform: { select: (o) => o.android } }));
  return exports;
}
const { THEMES, THEME_ORDER } = load('theme/tokens');
const { actorPortraitSlots, boardState, damageSince } = load('features/play/encounter/board');
function contrast(a, b) {
  const lum = (s) =>
    s
      .slice(1)
      .match(/../g)
      .map((h) => parseInt(h, 16) / 255)
      .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
      .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  const x = lum(a),
    y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
test('V2 all themes carry distinct motion, stamp, battle and native pack settings', () => {
  assert.equal(THEME_ORDER.length, 4);
  for (const path of [
    'stage.particleKind',
    'dice.shape',
    'dice.stampKind',
    'dice.rollEasing',
    'battle.zoneSurface',
    'battle.reticleStyle',
    'battle.hitFx',
    'audio.packId',
  ]) {
    const values = Object.values(THEMES).map((t) => path.split('.').reduce((o, k) => o[k], t));
    assert.ok(values.every(Boolean));
    assert.equal(new Set(values).size, 4);
  }
});
for (const id of THEME_ORDER)
  test('V2 contrast ' + id, () => {
    const t = THEMES[id];
    assert.equal(t.audio.packId, id);
    assert.equal(Object.keys(t.dice.stampLabels).length, 4);
    const pairs = [
      [t.onAccent, t.accent.primary],
      [t.die.text, t.die.fill],
      [t.text.primary, t.bg.base],
      [t.text.secondary, t.bg.base],
      [t.accentOnBase, t.bg.base],
      [t.disabled.text, t.disabled.bg],
    ];
    for (const bg of [t.bg.raised, t.bg.overlay]) {
      assert.ok(contrast(t.stage.outline, bg) >= 3);
      for (const fg of [...Object.values(t.onRaised), t.accentText, ...Object.values(t.semanticText)])
        pairs.push([fg, bg]);
    }
    if (id === 'manga') {
      assert.equal(t.onAccent, '#111111');
      pairs.push([t.accentText, t.accent.tertiary]);
    }
    for (const [a, b] of pairs) assert.ok(contrast(a, b) >= 4.5, a + ' on ' + b + ' = ' + contrast(a, b));
    console.log(
      id,
      'min text',
      Math.min(...pairs.map(([a, b]) => contrast(a, b))).toFixed(3),
      'button',
      contrast(t.onAccent, t.accent.primary).toFixed(3),
    );
  });
test('V2 board respects actual exits, player turn, living targets and committed HP changes', () => {
  const view = {
    status: 'active',
    encounterId: 'e',
    stateVersion: 2,
    currentActorIsPlayer: true,
    currentActorId: 'p',
    actors: ['p', 'a', 'b'].map((actorId, i) => ({
      actorId,
      side: i ? 'hostile' : 'party',
      zoneId: i ? 'B' : 'A',
      conditions: [],
      hp: 5,
    })),
    zones: [
      { zoneId: 'A', exits: ['B'] },
      { zoneId: 'B', exits: ['A'] },
      { zoneId: 'C', exits: [] },
    ],
  };
  assert.equal(boardState(view, 'b').target.actorId, 'b');
  assert.deepEqual(
    boardState(view).tiles.map((t) => t.reachable),
    [false, true, false],
  );
  const after = structuredClone(view);
  after.stateVersion++;
  after.actors[2].hp = 0;
  after.currentActorIsPlayer = false;
  assert.ok(boardState(after).tiles.every((t) => !t.reachable));
  assert.equal(boardState(after, 'b').target.actorId, 'a');
  assert.equal(damageSince(view, after)[0].lost, 5);
  assert.deepEqual(damageSince(after, view), []);
  assert.deepEqual(damageSince(view, { ...after, encounterId: 'x' }), []);
});

test('V2 WorldThemeOverrideCard scopes all packs and clears without writing the global theme', () => {
  const memory = new Map(),
    state = [];
  let cursor = 0,
    active;
  const React = {
    createContext: () => ({ Provider: 'provider' }),
    useContext: () => active,
    useCallback: (f) => f,
    useMemo: (f) => f(),
    useRef: (current) => ({ current }),
    useEffect: () => {},
    useState: (initial) => {
      const i = cursor++;
      if (i >= state.length) state.push(initial);
      return [
        state[i],
        (v) => {
          state[i] = typeof v === 'function' ? v(state[i]) : v;
        },
      ];
    },
  };
  const jsx = (type, props) => ({ type, props });
  function component(file) {
    const exports = {};
    const code = ts.transpileModule(fs.readFileSync('mobile/src/ui/' + file + '.tsx', 'utf8'), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        jsx: ts.JsxEmit.ReactJSX,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText;
    new Function('exports', 'require', code)(exports, (id) => {
      if (id === 'react') return React;
      if (id === 'react/jsx-runtime') return { jsx, jsxs: jsx };
      if (id.endsWith('tokens')) return { THEMES, THEME_ORDER, getTheme: (id) => THEMES[id] };
      if (id.endsWith('ThemeContext')) return ctx;
      if (id.includes('async-storage')) return { default: { setItem: async (k, v) => memory.set(k, v) } };
      return { StyleSheet: { create: (o) => o }, typeStyle: () => ({}) };
    });
    return exports;
  }
  const ctx = component('theme/ThemeContext');
  const { WorldThemeOverrideCard } = component('features/world-detail/WorldThemeOverrideCard');
  function render() {
    cursor = 0;
    active = ctx.ThemeProvider({ initialThemeId: 'ink' }).props.value;
    return WorldThemeOverrideCard({ worldId: 'world-A' }).props.children[1].props.children.flat();
  }
  for (const id of ['fantasy', 'manga', 'scifi', 'follow']) {
    render()
      .find((n) => n.props.testID === 'world-theme-' + id)
      .props.onPress();
    render();
    const effective = id === 'follow' ? 'ink' : id;
    assert.equal(active.themeForWorld('world-A'), THEMES[effective]);
    const scoped = ctx.ThemeScope({ themeId: active.themeIdForWorld('world-A') }).props.value;
    for (const key of ['stage', 'dice', 'battle', 'audio'])
      assert.equal(scoped.theme[key], THEMES[effective][key]);
    assert.equal(scoped.globalThemeId, 'ink');
    assert.equal(active.themeIdForWorld('world-B'), 'ink');
    assert.equal(active.themeId, 'ink');
    assert.deepEqual(
      JSON.parse(memory.get(ctx.WORLD_THEME_STORAGE_KEY)),
      id === 'follow' ? {} : { 'world-A': id },
    );
    assert.equal(memory.has(ctx.THEME_STORAGE_KEY), false);
  }
});

test('V2 stageBudget leaves room for dice on 360x640 and collapses at 2.0x font scale', () => {
  const code = ts.transpileModule(fs.readFileSync('mobile/src/ui/features/story/DynamicStage.tsx', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  const noop = () => ({});
  new Function('exports', 'require', code)(exports, (id) =>
    id === 'react-native'
      ? { StyleSheet: { create: (o) => o }, Text: 'Text', View: 'View' }
      : new Proxy(noop, { get: () => noop }),
  );
  // V2_GAME_FEEL_PLAN §3.1 authoritative stage budget table:
  // 360x640 normal 140-156 / compact 56; 360x720 normal 188-205 / compact 56;
  // >=800 normal 225-255 / compact 58; 1.3x normal 132-150 / compact 60; 2.0x 68/64.
  assert.ok(exports.stageBudget(640, 1.0, false) >= 140 && exports.stageBudget(640, 1.0, false) <= 156);
  assert.ok(exports.stageBudget(720, 1.0, false) >= 188 && exports.stageBudget(720, 1.0, false) <= 205);
  assert.equal(exports.stageBudget(640, 1.0, true), 56);
  assert.equal(exports.stageBudget(844, 1.0, true), 58);
  assert.equal(exports.stageBudget(640, 2.0, false), 68);
  assert.equal(exports.stageBudget(640, 2.0, true), 64);
  assert.ok(exports.stageBudget(720, 1.3, false) >= 132 && exports.stageBudget(720, 1.3, false) <= 150);
  assert.ok(exports.stageBudget(853, 1.0, false) >= 225 && exports.stageBudget(853, 1.0, false) <= 255);
});

test('V2 TurnCard sentence splitter handles single-paragraph buffered prose and manga GameInfoPanel uses base surface', () => {
  const code = ts.transpileModule(fs.readFileSync('mobile/src/ui/features/play/TurnCard.tsx', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  const noop = () => ({});
  new Function('exports', 'require', code)(exports, (id) =>
    id === 'react-native'
      ? { StyleSheet: { create: (o) => o }, Text: 'Text', View: 'View' }
      : new Proxy(noop, { get: () => noop }),
  );
  assert.deepEqual(
    exports.splitProseSentences('你检查了现场。找到两张旧票根！下一刻灯光熄灭？'),
    ['你检查了现场。', '找到两张旧票根！', '下一刻灯光熄灭？'],
  );
  assert.deepEqual(exports.splitProseSentences('第一段\n第二段'), ['第一段', '第二段']);
  const infoSrc = fs.readFileSync('mobile/src/ui/features/play/panels/GameInfoPanel.tsx', 'utf8');
  assert.match(infoSrc, /backgroundColor:\s*theme\.bg\.base/);
  assert.doesNotMatch(infoSrc, /backgroundColor:\s*theme\.bg\.raised/);
});

test('V2 encounter actorPortraitSlots assigns deterministic collision-free slots across party and hostiles', () => {
  const trio = [
    { actorId: 'actor-player', name: 'LuXing', side: 'party' },
    { actorId: 'tpl-guard-h1', name: '巡夜打手', side: 'hostile' },
    { actorId: 'tpl-scout-h2', name: '持刃暗哨', side: 'hostile' },
  ];
  const slotsA = actorPortraitSlots(trio, 2);
  const slotsB = actorPortraitSlots([...trio].reverse(), 2);
  assert.deepEqual(slotsA, slotsB, 'slot assignment must be invariant to actor ordering');
  assert.equal(slotsA['actor-player'], 2, 'player honors chosen opening portrait slot');
  assert.equal(new Set(Object.values(slotsA)).size, 3, 'all 3 actors must have distinct portrait slots');

  // Stress up to 9 actors (encounter cap) with identical names: still zero collisions.
  const crowd = Array.from({ length: 9 }, (_, i) => ({
    actorId: i < 3 ? `ally-${i}` : `enemy-${i}`,
    name: '同名角色',
    side: i < 3 ? 'party' : 'hostile',
  }));
  const crowdSlots = actorPortraitSlots(crowd);
  assert.equal(new Set(Object.values(crowdSlots)).size, 9);
  assert.ok(Object.values(crowdSlots).every((s) => Number.isInteger(s) && s >= 0 && s < 10));
});

test('V2 Button disabled state uses opaque readable semantic tokens without low-opacity washout', () => {
  const code = ts.transpileModule(fs.readFileSync('mobile/src/ui/components/Button.tsx', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const jsx = (type, props) => ({ type, props: props ?? {} });
  for (const id of THEME_ORDER) {
    const t = THEMES[id];
    const exports = {};
    new Function('exports', 'require', code)(exports, (req) => {
      if (req === 'react') return { default: {} };
      if (req === 'react/jsx-runtime') return { jsx, jsxs: jsx };
      if (req === 'react-native') return { Pressable: 'Pressable', StyleSheet: { create: (o) => o }, Text: 'Text', View: 'View' };
      if (req.includes('ThemeContext')) return { useTheme: () => ({ theme: t }) };
      if (req.includes('Surface')) return { Surface: 'Surface' };
      if (req.includes('typography')) return { typeStyle: () => ({}) };
      if (req.includes('a11y')) return { useVerticalHitSlop: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) };
      return {};
    });
    const el = exports.Button({ label: '攻击 巡夜打手', variant: 'primary', disabled: true });
    const pressStyle = el.props.style({ pressed: false }).flat().filter(Boolean);
    assert.ok(!pressStyle.some((s) => typeof s.opacity === 'number' && s.opacity < 0.8), `${id} disabled must not wash out via low opacity`);
    const surface = el.props.children;
    assert.equal(surface.props.backgroundColor, t.disabled.bg);
    assert.equal(surface.props.borderColor, t.disabled.border);
    assert.equal(surface.props.shadow, null, `${id} disabled drops hard comic shadow`);
    const text = surface.props.children[1];
    assert.equal(text.props.style[1].color, t.disabled.text);
    assert.ok(contrast(t.disabled.text, t.disabled.bg) >= 4.5, `${id} disabled contrast >= 4.5`);
  }
});

test('V2 ProjectCard renders a visible unpadded row book spine without negative clipping', () => {
  const src = fs.readFileSync('mobile/src/ui/features/library/ProjectCard.tsx', 'utf8');
  assert.match(src, /<Card\s+radiusSize="sm"\s+unpadded/);
  assert.doesNotMatch(src, /left:\s*-16/);
  assert.match(src, /flexDirection:\s*'row'/);
  assert.match(src, /testID=\{`project-spine-\$\{project\.worldId\}`\}/);
});

test('V2 ThumbActionDock expanded ratio and computeFitScrollY prevent top-title slicing', () => {
  const code = ts.transpileModule(fs.readFileSync('mobile/src/ui/features/story/ThumbActionDock.tsx', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  const noop = () => ({});
  new Function('exports', 'require', code)(exports, (req) =>
    req === 'react-native'
      ? { Pressable: 'Pressable', Text: 'Text', View: 'View', useWindowDimensions: () => ({ height: 844, fontScale: 1 }) }
      : new Proxy(noop, { get: () => noop }),
  );
  // §3.1 bottom dock max share: normal <=44% on >=800, <=46% on 720, <=48% on 640/1.3x.
  assert.ok(exports.dockRatio(844, 1.0, { expanded: false }) > 0.3 && exports.dockRatio(844, 1.0, { expanded: false }) <= 0.44);
  assert.ok(exports.dockRatio(720, 1.0, { expanded: false }) <= 0.46);
  assert.ok(exports.dockRatio(640, 1.0, { expanded: false }) <= 0.48);
  assert.ok(exports.dockRatio(844, 1.3, { expanded: false }) <= 0.48);
  assert.ok(exports.dockRatio(844, 1.0, { expanded: true }) >= 0.45 && exports.dockRatio(844, 1.0, { expanded: true }) <= 0.58);
  assert.ok(exports.dockRatio(640, 1.0, { expanded: true }) >= 0.5 && exports.dockRatio(640, 1.0, { expanded: true }) <= 0.58);
  // Real flow-step-2-risk scenario: card height 291 inside 311 viewport at top=12 must NOT scroll past top (12).
  const yFit = exports.computeFitScrollY(12, 291, 311, 0);
  assert.ok(yFit == null || yFit <= 12, `scroll ${yFit} must never clip top=12`);
  // Oversized card (height 420 > viewport 300) aligns to card top (top - 12 = 88).
  assert.equal(exports.computeFitScrollY(100, 420, 300, 0), 88);
});

test('V2 PlayActionArea filters duplicate combat controls when tactics grid is active', () => {
  const code = ts.transpileModule(fs.readFileSync('mobile/src/ui/features/play/PlayActionArea.tsx', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  const noop = () => ({});
  new Function('exports', 'require', code)(exports, () => new Proxy(noop, { get: () => noop }));
  const sample = [
    { id: 'choose-target', kind: 'inspect', target: 'combatants', label: '选择攻击目标' },
    { id: 'attack-target', kind: 'attack', targetActorId: 'e1', label: '攻击' },
    { id: 'rescue-ally', kind: 'rescue', targetActorId: 'a1', label: '援救' },
    { id: 'retreat', kind: 'retreat', label: '撤离' },
    { id: 'special', kind: 'act', intent: '掀翻火盆', label: '掀翻火盆' },
  ];
  assert.deepEqual(
    exports.filterEncounterOperationalChoices(sample, true).map((c) => c.id),
    ['special'],
  );
  assert.equal(exports.filterEncounterOperationalChoices(sample.slice(0, 4), true).length, 0);
});

test('V2 useReducedMotion re-checks system setting when AppState returns to active', async () => {
  const code = ts.transpileModule(fs.readFileSync('mobile/src/ui/components/a11y.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  let reducedSetting = false;
  let stateValue = true;
  let effectCleanup = null;
  let appStateListener = null;
  let removedReduce = 0;
  let removedApp = 0;
  const exports = {};
  new Function('exports', 'require', code)(exports, (req) => {
    if (req === 'react') {
      return {
        useState: (init) => {
          stateValue = init;
          return [stateValue, (next) => { stateValue = next; }];
        },
        useEffect: (fn) => { effectCleanup = fn(); },
        useMemo: (fn) => fn(),
      };
    }
    if (req === 'react-native') {
      return {
        AccessibilityInfo: {
          isReduceMotionEnabled: async () => reducedSetting,
          addEventListener: () => ({ remove: () => { removedReduce += 1; } }),
        },
        AppState: {
          addEventListener: (_evt, cb) => {
            appStateListener = cb;
            return { remove: () => { removedApp += 1; } };
          },
        },
      };
    }
    return { useTheme: () => ({ theme: THEMES.ink }) };
  });
  exports.useReducedMotion();
  await Promise.resolve();
  assert.equal(stateValue, false);
  reducedSetting = true;
  assert.equal(typeof appStateListener, 'function');
  appStateListener('background');
  await Promise.resolve();
  assert.equal(stateValue, false, 'background event does not trigger foreground sync');
  appStateListener('active');
  await Promise.resolve();
  assert.equal(stateValue, true, 'returning to active re-queries reduce motion');
  effectCleanup();
  assert.equal(removedReduce, 1);
  assert.equal(removedApp, 1);
});

test('V2 ShineWordResponseModule separates haptic silent-mode gate from audible audio gate and StoryHeader strips stray dots', () => {
  const kt = fs.readFileSync('mobile/android/app/src/main/java/com/shineword/app/ShineWordResponseModule.kt', 'utf8');
  assert.match(kt, /RINGER_MODE_SILENT/);
  assert.match(kt, /fun haptic[\s\S]*?hapticAllowed\(\)/);
  assert.match(kt, /fun playCue[\s\S]*?!audible\(\)/);

  const headerCode = ts.transpileModule(fs.readFileSync('mobile/src/ui/features/story/StoryHeader.tsx', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  const noop = () => ({});
  new Function('exports', 'require', headerCode)(exports, (req) =>
    req === 'react-native'
      ? { StyleSheet: { create: (o) => o }, PixelRatio: { getFontScale: () => 1 }, Pressable: 'Pressable', Text: 'Text', View: 'View', useWindowDimensions: () => ({ width: 390, height: 844, fontScale: 1 }) }
      : new Proxy(noop, { get: () => noop }),
  );
  assert.equal(exports.formatHeaderLocation('青石巷 · '), '青石巷');
  assert.equal(exports.formatHeaderLocation(' · 票柜 · '), '票柜');
  assert.equal(exports.formatHeaderLocation('雾津 · 票柜'), '雾津 · 票柜');
});
