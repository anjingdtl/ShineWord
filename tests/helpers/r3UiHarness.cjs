'use strict';
/**
 * Lightweight React-like hook runtime + TSX module loader for R3 component tests.
 * Executes real mobile TSX sources (transpiled on the fly) and real pure domain
 * helpers from dist/. No native bridge, network, or emulator required.
 */
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

const ROOT = path.resolve(__dirname, '..', '..');
const UI = path.join(ROOT, 'mobile/src/ui');

function loadRealTokens() {
  const file = path.join(UI, 'theme/tokens.ts');
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  new Function('exports', 'require', code)(exports, () => ({ Platform: { select: o => o.android ?? o.default } }));
  return exports;
}

function chainable() {
  const fn = function () { return proxy; };
  const proxy = new Proxy(fn, { get: () => chainable(), apply: () => proxy });
  return proxy;
}

function createHarness(options = {}) {
  let dims = { width: 360, height: 720, fontScale: 1, ...(options.dims ?? {}) };
  let insets = { top: 24, bottom: 20, left: 0, right: 0, ...(options.insets ?? {}) };
  let activeThemeId = options.themeId ?? 'ink';
  const worldThemes = options.worldThemes ?? {};
  const { THEMES, THEME_ORDER, getTheme } = loadRealTokens();

  let hookScope = '';
  let hookIndex = 0;
  const scopeHooks = new Map(); // hookScope -> Array of hook entries
  let frames = [];
  let clock = 1_700_000_000_000;
  const realNow = Date.now;
  Date.now = () => clock;

  const scrollCalls = [];
  const backHandlers = [];
  const keyboardListeners = {};
  const appStateListeners = [];
  const navCalls = [];
  const storage = new Map(options.storage ?? []);
  const reduceMotionState = { enabled: false };
  const nav = {
    navigate: (...args) => { navCalls.push(['navigate', ...args]); },
    replace: (...args) => { navCalls.push(['replace', ...args]); },
    popTo: (...args) => { navCalls.push(['popTo', ...args]); },
    goBack: () => { navCalls.push(['goBack']); },
    canGoBack: () => true,
    setOptions: () => {},
  };

  function runCleanups(key) {
    const entry = hookData.get(key);
    if (entry && entry.cleanups.length) {
      for (const c of entry.cleanups.splice(0)) {
        try { c(); } catch { /* cleanup best effort */ }
      }
    }
  }

  const React = {
    createElement: (type, props, ...children) => ({
      type,
      props: {
        ...(props ?? {}),
        ...(children.length ? { children: children.length === 1 ? children[0] : children } : {}),
      },
    }),
    Fragment: 'Fragment',
    useState(initial) {
      if (!scopeHooks.has(hookScope)) scopeHooks.set(hookScope, []);
      const list = scopeHooks.get(hookScope);
      const idx = hookIndex++;
      if (!(idx in list)) list[idx] = { kind: 'state', value: typeof initial === 'function' ? initial() : initial, cleanups: [] };
      const entry = list[idx];
      const setState = next => {
        entry.value = typeof next === 'function' ? next(entry.value) : next;
      };
      return [entry.value, setState];
    },
    useRef(initial) {
      if (!scopeHooks.has(hookScope)) scopeHooks.set(hookScope, []);
      const list = scopeHooks.get(hookScope);
      const idx = hookIndex++;
      if (!(idx in list)) list[idx] = { kind: 'ref', value: { current: initial }, cleanups: [] };
      return list[idx].value;
    },
    useEffect(fn, deps) {
      if (!scopeHooks.has(hookScope)) scopeHooks.set(hookScope, []);
      const list = scopeHooks.get(hookScope);
      const idx = hookIndex++;
      const prev = list[idx];
      const changed = !prev || prev.kind !== 'effect' || !deps || prev.deps?.length !== deps.length
        || deps.some((d, i) => !Object.is(d, prev.deps[i]));
      if (!prev || prev.kind !== 'effect') list[idx] = { kind: 'effect', deps, cleanups: [] };
      if (changed) {
        const entry = list[idx];
        for (const c of entry.cleanups.splice(0)) { try { c(); } catch {} }
        entry.deps = deps;
        const cleanup = fn();
        if (typeof cleanup === 'function') entry.cleanups.push(cleanup);
      }
    },
    useLayoutEffect(fn, deps) { React.useEffect(fn, deps); },
    useMemo(fn) { hookIndex++; return fn(); },
    useCallback(fn) { hookIndex++; return fn; },
    useContext(ctx) { return ctx.__value ?? {}; },
    createContext(defaultValue) { const ctx = { __value: defaultValue, __isContext: true }; ctx.Provider = { __isContextProvider: true, __ctx: ctx }; return ctx; },
  };

  const jsx = (type, props) => ({ type, props: props ?? {} });

  const reactNative = {
    View: 'View',
    Text: 'Text',
    Pressable: 'Pressable',
    TextInput: 'TextInput',
    Image: 'Image',
    Modal: 'Modal',
    Switch: 'Switch',
    ScrollView: props => {
      if (props.ref && typeof props.ref === 'object') {
        props.ref.current = {
          scrollTo: opts => { scrollCalls.push(['scrollTo', opts]); },
          scrollToEnd: opts => { scrollCalls.push(['scrollToEnd', opts]); },
        };
      }
      return { type: 'ScrollView', props };
    },
    FlatList: 'FlatList',
    StyleSheet: {
      create: styles => styles,
      hairlineWidth: 1,
      absoluteFill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
      flatten: style => Object.assign({}, ...flattenStyle(style)),
    },
    BackHandler: {
      addEventListener(_event, handler) {
        const entry = { handler, active: true };
        backHandlers.push(entry);
        return { remove() { entry.active = false; } };
      },
    },
    Keyboard: {
      dismiss() {},
      isVisible: () => false,
      addListener(name, handler) {
        keyboardListeners[name] = handler;
        return { remove() { delete keyboardListeners[name]; } };
      },
    },
    useWindowDimensions: () => dims,
    PixelRatio: { getFontScale: () => dims.fontScale },
    Platform: { OS: 'android', select: o => o.android ?? o.default },
    AccessibilityInfo: {
      isReduceMotionEnabled: async () => reduceMotionState.enabled,
      addEventListener: () => ({ remove() {} }),
    },
    AppState: {
      currentState: 'active',
      addEventListener: (_e, cb) => {
        appStateListeners.push(cb);
        return { remove() { const i = appStateListeners.indexOf(cb); if (i >= 0) appStateListeners.splice(i, 1); } };
      },
    },
    NativeModules: {
      ShineWordResponse: { playCue() {}, haptic() {}, v2UiMode: options.v2UiMode ?? 'v2' },
    },
    Animated: {
      View: 'Animated.View', Text: 'Animated.Text', Image: 'Animated.Image',
      Value: class { constructor(v) { this.value = v; } setValue(v) { this.value = v; } interpolate() { return 0; } },
      timing: () => ({ start(cb) { cb && cb({ finished: true }); }, stop() {} }),
      sequence: () => ({ start() {}, stop() {} }),
      createAnimatedComponent: c => c,
    },
    KeyboardAvoidingView: 'KeyboardAvoidingView',
    Alert: { alert: (...args) => { alerts.push(args); } },
  };
  const alerts = [];

  function flattenStyle(style) {
    if (!style) return [];
    if (Array.isArray(style)) return style.flatMap(flattenStyle);
    return typeof style === 'object' ? [style] : [];
  }

  const stubs = new Map();
  const loaded = new Map();
  const customRequire = new Map();

  function themeCtxValue() {
    const theme = THEMES[activeThemeId];
    return {
      theme,
      themeId: activeThemeId,
      globalThemeId: activeThemeId,
      themeIdForWorld: worldId => (worldId && worldThemes[worldId]) || activeThemeId,
      themeForWorld: worldId => THEMES[(worldId && worldThemes[worldId]) || activeThemeId],
      setThemeId: id => { activeThemeId = id; },
      setWorldThemeId: (worldId, id) => { if (id) worldThemes[worldId] = id; else delete worldThemes[worldId]; },
      worldThemeMap: worldThemes,
      scanlines: theme.effects.scanlines,
      toggleScanlines() {},
      hydrated: true,
    };
  }

  // Default theme stubs using real tokens (tests can override with real ThemeContext).
  stubs.set(path.join(UI, 'theme/ThemeContext.tsx'), {
    useTheme: () => themeCtxValue(),
    ThemeScope: props => props.children,
    ScanlineOverlay: () => null,
    THEMES,
  });
  stubs.set(path.join(UI, 'theme/index.ts'), {
    useTheme: () => themeCtxValue(),
    THEMES,
    ThemeScope: props => props.children,
  });
  // QuayResponse: default performance scale configurable, cue recording.
  const cues = [];
  let performanceScale = options.performanceScale ?? 0;
  stubs.set(path.join(UI, 'features/harbor/QuayResponse.ts'), {
    usePerformance: () => ({
      scale: performanceScale,
      rhythm: performanceScale === 0 ? 'instant' : 'cinema',
      reduced: reduceMotionState.enabled,
      cue: kind => { cues.push(kind); },
    }),
    readResponse: async () => false,
    setResponse: async () => {},
    playCue: (kind) => { cues.push(kind); },
    reportPage: () => {},
  });
  stubs.set(path.join(UI, 'features/harbor/useReadingAnchor.ts'), {
    useReadingAnchor: () => ({ title: { current: null }, read: () => {} }),
  });

  function resolveFile(fromDir, request) {
    const base = path.resolve(fromDir, request);
    // Core src/ imports outside mobile/ resolve to compiled dist/ first.
    const m = base.match(/[\\/]src[\\/](.+)$/);
    if (m && !base.includes(`${path.sep}mobile${path.sep}`)) {
      const rel = m[1].replace(/[\\/]/g, path.sep);
      for (const candidate of [path.join(ROOT, 'dist', rel + '.js'), path.join(ROOT, 'dist', rel, 'index.js')]) {
        if (fs.existsSync(candidate)) return candidate;
      }
    }
    for (const candidate of [`${base}.tsx`, `${base}.ts`, `${base}.js`, path.join(base, 'index.tsx'), path.join(base, 'index.ts')]) {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
    }
    return null;
  }

  function load(file) {
    if (stubs.has(file)) return stubs.get(file);
    if (loaded.has(file)) return loaded.get(file);
    if (file.endsWith('.js') && file.includes(`${path.sep}dist${path.sep}`)) {
      const req = require(file);
      loaded.set(file, req);
      return req;
    }
    const source = fs.readFileSync(file, 'utf8');
    const compiled = ts.transpileModule(source, {
      fileName: file,
      compilerOptions: {
        module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX,
        target: ts.ScriptTarget.ES2022, esModuleInterop: true,
      },
    }).outputText;
    const instance = new Module(file, module);
    instance.filename = file;
    instance.paths = Module._nodeModulePaths(path.dirname(file));
    instance.require = request => {
      if (request === 'react') return React;
      if (request === 'react/jsx-runtime') return { jsx, jsxs: jsx, Fragment: 'Fragment' };
      if (request === 'react-native') return reactNative;
      if (request === 'react-native-reanimated') {
        return {
          __esModule: true,
          default: { View: 'Animated.View', Text: 'Animated.Text', createAnimatedComponent: c => c },
          useSharedValue: v => ({ value: v }),
          useAnimatedStyle: fn => fn(),
          withTiming: v => v, withDelay: (_d, v) => v, withSpring: v => v, withRepeat: v => v, withSequence: (...v) => v[0], interpolate: () => 0,
          cancelAnimation: () => {},
          FadeIn: chainable(), FadeInUp: chainable(), FadeInDown: chainable(), FadeOut: chainable(),
          ZoomIn: chainable(), SlideInLeft: chainable(), BounceIn: chainable(),
          Easing: { out: x => x, cubic: {}, bounce: {}, exp: {}, linear: {} },
        };
      }
      if (request === 'react-native-gesture-handler') {
        return { GestureDetector: 'GestureDetector', Gesture: { Pan: () => chainable(), Tap: () => chainable() } };
      }
      if (request === 'react-native-svg') {
        return new Proxy({ __esModule: true, default: 'Svg', Svg: 'Svg', Path: 'Path' }, { get: (t, k) => (k in t ? t[k] : String(k)) });
      }
      if (request === 'lucide-react-native') {
        return new Proxy({ __esModule: true }, { get: (_t, k) => (k === '__esModule' ? true : `Icon.${String(k)}`) });
      }
      if (request === '@react-native-async-storage/async-storage') {
        return {
          __esModule: true,
          default: {
            getItem: async k => (storage.has(k) ? storage.get(k) : null),
            setItem: async (k, v) => { storage.set(k, String(v)); },
            removeItem: async k => { storage.delete(k); },
          },
        };
      }
      if (request === '@react-navigation/native') {
        return { useNavigation: () => nav, useRoute: () => ({ params: options.routeParams ?? {} }), useFocusEffect: fn => React.useEffect(fn, []) };
      }
      if (request === '@react-navigation/native-stack') return {};
      if (request === 'react-native-safe-area-context') return { useSafeAreaInsets: () => insets };
      if (customRequire.has(request)) return customRequire.get(request);
      if (request.startsWith('.')) {
        const target = resolveFile(path.dirname(file), request);
        if (target) return load(target);
      }
      if (path.isAbsolute(request) && fs.existsSync(request)) return load(request);
      return new Proxy({}, { get: (_t, key) => (key === '__esModule' ? true : key === 'default' ? {} : String(key)) });
    };
    loaded.set(file, instance.exports);
    instance._compile(compiled, file);
    loaded.set(file, instance.exports);
    return instance.exports;
  }

  function renderFn(fn, props, scopePath) {
    const prevScope = hookScope;
    const prevIndex = hookIndex;
    hookScope = scopePath;
    hookIndex = 0;
    try {
      return fn(props);
    } finally {
      hookScope = prevScope;
      hookIndex = prevIndex;
    }
  }

  function collect(element, pathStr = 'r', visitedScopes = new Set()) {
    const nodes = [];
    const walk = (node, p) => {
      if (node == null || typeof node === 'boolean') return;
      if (Array.isArray(node)) {
        node.forEach((child, i) => walk(child, `${p}.${i}`));
        return;
      }
      if (typeof node !== 'object' || !node.props) return;
      if (node.type === 'Fragment') { walk(node.props.children, `${p}.f`); return; }
      if (node.type && node.type.__isContextProvider) {
        const ctx = node.type.__ctx;
        const prevVal = ctx.__value;
        ctx.__value = node.props.value;
        try { walk(node.props.children, `${p}.prov`); } finally { ctx.__value = prevVal; }
        return;
      }
      if (typeof node.type === 'function') {
        const scopeKey = `${p}:${node.type.name || 'anon'}`;
        const rendered = renderFn(node.type, node.props, scopeKey);
        walk(rendered, `${p}>${scopeKey}`);
        return;
      }
      if (node.type === 'FlatList') {
        nodes.push(node);
        const fp = `${p}>FlatList`;
        walk(node.props.ListHeaderComponent, `${fp}.h`);
        const data = node.props.data ?? [];
        data.forEach((item, index) => walk(node.props.renderItem({ item, index }), `${fp}.i${index}`));
        if (!data.length) walk(node.props.ListEmptyComponent, `${fp}.empty`);
        walk(node.props.ListFooterComponent, `${fp}.ft`);
        return;
      }
      nodes.push(node);
      walk(node.props.children, `${p}.c`);
    };
    walk(element, pathStr);
    return nodes;
  }

  function stub(relativeFromUi, exports) {
    stubs.set(path.join(UI, relativeFromUi), exports);
  }
  function stubAbs(file, exports) { stubs.set(file, exports); }
  function clearLoaded() { loaded.clear(); }

  function findAll(nodes, testID) {
    return nodes.filter(n => n.props && n.props.testID === testID);
  }
  function findByTestID(nodes, testID) {
    return nodes.find(n => n.props && n.props.testID === testID);
  }
  function press(nodes, testID) {
    const node = findByTestID(nodes, testID);
    if (!node) throw new Error(`missing testID ${testID}; have: ${nodes.map(n => n.props?.testID).filter(Boolean).join(',')}`);
    if (node.props.disabled) throw new Error(`control ${testID} is disabled`);
    node.props.onPress?.();
  }
  function pressHardwareBack() {
    for (let i = backHandlers.length - 1; i >= 0; i -= 1) {
      const entry = backHandlers[i];
      if (!entry.active) continue;
      if (entry.handler()) return true;
    }
    return false;
  }
  async function flush(turns = 25) {
    for (let i = 0; i < turns; i += 1) await new Promise(resolve => setImmediate(resolve));
    const pending = frames;
    frames = [];
    for (const fn of pending) fn();
  }

  const trackedIntervals = new Set();
  const prevSetInterval = global.setInterval;
  const prevClearInterval = global.clearInterval;
  global.setInterval = (fn, ms, ...rest) => {
    const id = prevSetInterval(fn, ms, ...rest);
    if (id && typeof id.unref === 'function') id.unref();
    trackedIntervals.add(id);
    return id;
  };
  global.clearInterval = id => {
    trackedIntervals.delete(id);
    prevClearInterval(id);
  };

  const prevRaf = global.requestAnimationFrame;
  const prevCancel = global.cancelAnimationFrame;
  global.requestAnimationFrame = fn => { frames.push(fn); return frames.length; };
  global.cancelAnimationFrame = () => {};

  return {
    UI, ROOT, THEMES, THEME_ORDER, getTheme,
    load, stub, stubAbs, clearLoaded, collect, renderFn,
    findAll, findByTestID, press, pressHardwareBack, flush,
    React, jsx, reactNative,
    storage, scrollCalls, cues, navCalls, alerts, backHandlers, keyboardListeners, appStateListeners,
    advance(ms) { clock += ms; },
    getNow() { return clock; },
    setDims(next) { dims = { ...dims, ...next }; },
    getDims() { return dims; },
    setInsets(next) { insets = { ...insets, ...next }; },
    getInsets() { return insets; },
    setTheme(id) { activeThemeId = id; },
    setPerformanceScale(s) { performanceScale = s; },
    setReduceMotion(on) { reduceMotionState.enabled = on; },
    clearHooks() {
      for (const id of trackedIntervals) prevClearInterval(id);
      trackedIntervals.clear();
      scopeHooks.clear();
      backHandlers.length = 0;
      scrollCalls.length = 0;
      navCalls.length = 0;
      cues.length = 0;
    },
    dispose() {
      for (const id of trackedIntervals) prevClearInterval(id);
      trackedIntervals.clear();
      global.setInterval = prevSetInterval;
      global.clearInterval = prevClearInterval;
      Date.now = realNow;
      global.requestAnimationFrame = prevRaf;
      global.cancelAnimationFrame = prevCancel;
    },
  };
}

module.exports = { createHarness };
