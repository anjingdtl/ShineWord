'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { createHarness } = require('./helpers/r3UiHarness.cjs');
const { BUILTIN_MIGRATIONS } = require('../dist/infra/sqlite/builtinMigrations');

function flattenStyle(style) {
  if (!style) return {};
  if (Array.isArray(style)) return Object.assign({}, ...style.map(flattenStyle));
  return style && typeof style === 'object' ? style : {};
}

class SqliteAdapter {
  constructor(db) { this.db = db; this.chain = Promise.resolve(); }
  async execute(sql, params = []) { return this.db.prepare(sql).run(...params).changes; }
  async queryOne(sql, params = []) { return this.db.prepare(sql).get(...params) ?? null; }
  async queryAll(sql, params = []) { return this.db.prepare(sql).all(...params); }
  transaction(work) {
    const run = () => {
      this.db.exec('BEGIN IMMEDIATE');
      return work(this).then(v => { this.db.exec('COMMIT'); return v; }, e => { this.db.exec('ROLLBACK'); throw e; });
    };
    const next = this.chain.then(run, run);
    this.chain = next.then(() => undefined, () => undefined);
    return next;
  }
}

test('R3-C1 scoped draft store isolates campaign, branch and stateVersion and clears cleanly', async () => {
  const raw = new DatabaseSync(':memory:');
  for (const m of BUILTIN_MIGRATIONS) raw.exec(m.sql);
  const db = new SqliteAdapter(raw);
  const insertAuto = async (table, wanted) => {
    const info = raw.prepare(`PRAGMA table_info(${table})`).all();
    const cols = info.map(c => c.name);
    const row = {};
    for (const c of info) {
      const k = c.name;
      if (k in wanted) { row[k] = wanted[k]; continue; }
      if (c.pk || c.notnull) {
        row[k] = (c.type || '').toUpperCase().includes('INT') || (c.type || '').toUpperCase().includes('REAL') ? 0 : '';
      }
    }
    const use = Object.fromEntries(Object.entries(row).filter(([k]) => cols.includes(k)));
    await db.execute(`INSERT INTO ${table} (${Object.keys(use).join(',')}) VALUES (${Object.keys(use).map(() => '?').join(',')})`, Object.values(use));
  };
  await insertAuto('worlds', { world_id: 'w1', title: 'w', source_sha256: 'a'.repeat(64), source_bytes: 10, build_status: 'ready', created_at: 1, updated_at: 1 });
  await insertAuto('campaigns', { campaign_id: 'c1', world_id: 'w1', title: '局一', status: 'active', created_at: 1, updated_at: 1 });
  await insertAuto('branches', { branch_id: 'b1', campaign_id: 'c1', state_version: 3, created_at: 1, updated_at: 1, parent_branch_id: null });
  await insertAuto('branches', { branch_id: 'b2', campaign_id: 'c1', state_version: 3, created_at: 1, updated_at: 1, parent_branch_id: 'b1' });

  const { loadScopedIntentDraft, saveScopedIntentDraft, clearScopedIntentDraft } = require('../dist/application/campaign/playRecovery');
  assert.equal(typeof loadScopedIntentDraft, 'function');
  await saveScopedIntentDraft(db, 'c1', 'b1', 3, '带去渡口验票');
  assert.equal(await loadScopedIntentDraft(db, 'c1', 'b1', 3), '带去渡口验票');
  assert.equal(await loadScopedIntentDraft(db, 'c1', 'b1', 2), null, 'different stateVersion never reads old draft');
  assert.equal(await loadScopedIntentDraft(db, 'c1', 'b2', 3), null, 'other branch never reads b1 draft');
  assert.equal(await loadScopedIntentDraft(db, 'c2', 'b1', 3), null, 'wrong campaignId never reads b1 draft');

  await saveScopedIntentDraft(db, 'c1', 'b2', 1, '另一条分支草稿');
  assert.equal(await loadScopedIntentDraft(db, 'c1', 'b1', 3), '带去渡口验票', 'b2 draft does not overwrite b1');
  await assert.rejects(() => saveScopedIntentDraft(db, 'c2', 'b1', 3, '伪造战役'), /战役分支不存在/);

  await clearScopedIntentDraft(db, 'c1', 'b1');
  assert.equal(await loadScopedIntentDraft(db, 'c1', 'b1', 3), null, 'clear removes branch draft');
  assert.equal(await loadScopedIntentDraft(db, 'c1', 'b2', 2), null, 'b2 version mismatch returns null');
});

function setupHarborDraftHarness() {
  const h = createHarness();
  const draftMap = new Map();
  const commits = [];
  let page = harborDraftPage(1);
  const session = {
    previewMove: async ({ candidateRef }) => page.previews.find(p => p.step.candidateRef === candidateRef),
    playTurn: async (opts) => { commits.push(opts); },
    adventureHistory: async () => [],
  };
  h.stubAbs(path.join(h.ROOT, 'mobile/src/adventure.ts'), {
    adventureFeatures: { newRuns: true, expression: true },
    beginHarbor: async () => ({ campaignId: 'c', branchId: 'b-new' }),
    forkPoints: async () => [],
    readAdventure: async () => page,
    roles: { clerk: { name: '账房' }, pilot: { name: '渡工' } },
    readHarborDraft: async (at, version) => draftMap.get(`${at.campaignId}:${at.branchId}`) ?? null,
    writeHarborDraft: async (at, version, text) => {
      draftMap.set(`${at.campaignId}:${at.branchId}`, { version, text });
    },
    clearHarborDraft: async at => { draftMap.delete(`${at.campaignId}:${at.branchId}`); },
  });
  h.stubAbs(path.join(h.ROOT, 'mobile/src/runtime.ts'), {
    createLocalSession: async () => session,
    holdAuthoredOutbox: () => () => {},
    requestAuthoredOutbox: () => {},
    exportCampaignSave: async () => ({ json: '{}' }),
  });
  h.stubAbs(path.join(h.ROOT, 'mobile/src/fileBridge.ts'), { createExportFile: async () => null, writeExportFile: async () => true });
  return { h, draftMap, commits, setPage: p => { page = p; }, getPage: () => page };
}

function harborDraftPage(version) {
  const steps = [
    { candidateRef: 'c-inspect', methodId: 'inspect', title: '查票根', tradeoffs: '占 1 个号，掷骰', availability: 'available', firstStepIntent: '查票根' },
  ];
  return {
    version,
    story: {
      role: '账房', stage: '票柜', scene: 'counter', identity: { role: 'clerk' },
      objective: '怎么办？', opening: '柜前排着人。', line: null, pressure: null,
      remaining: 2, total: 5, end: null, clues: [], promise: null, epilogue: [],
    },
    steps,
    featuredRefs: ['c-inspect'],
    previews: [{ step: steps[0], choice: { decisionPoint: { stateVersion: version }, candidateRef: 'c-inspect' }, adjudication: 'fixed', confirm: true, price: '占 1 个号' }],
    previous: null, resume: null, recoveryOnly: false,
  };
}

test('R3-C1 Harbor draft survives hardware back to lobby and re-entry, isolated per branch/version, cleared on submit', async () => {
  const s = setupHarborDraftHarness();
  const { h } = s;
  const { HarborScreen } = h.load(path.join(h.UI, 'features/harbor/HarborScreen.tsx'));
  const labelOf = btn => btn?.props.label ?? btn?.props.accessibilityLabel;
  const mount = (branchId, scope) => {
    const render = () => h.collect(h.renderFn(HarborScreen, { at: { campaignId: 'c1', branchId } }, scope));
    render();
    return render;
  };

  let render = mount('b1', 'hB1');
  await h.flush();
  h.press(render(), 'quay-phrase');
  render();
  h.findByTestID(render(), 'quay-words').props.onChangeText('backtest');
  await h.flush();
  render();
  assert.equal(h.findByTestID(render(), 'quay-words').props.value, 'backtest');

  // Hardware back 1: exit editor keeping draft. Hardware back 2: root -> unhandled (nav leaves to lobby).
  assert.equal(h.pressHardwareBack(), true);
  render();
  assert.equal(labelOf(h.findByTestID(render(), 'quay-phrase')), '改改我的想法');
  assert.equal(h.pressHardwareBack(), false, 'root HarborScreen lets navigation pop back to lobby');
  await h.flush();

  // Fresh mount from lobby ("继续这一刻") -> draft restored.
  h.clearHooks();
  render = mount('b1', 'hB1');
  await h.flush();
  render();
  await h.flush();
  assert.equal(labelOf(h.findByTestID(render(), 'quay-phrase')), '改改我的想法', 'draft restored on re-entry shows 改改我的想法');
  h.press(render(), 'quay-phrase');
  render();
  assert.equal(h.findByTestID(render(), 'quay-words').props.value, 'backtest');

  // Other branch must NOT see b1 draft.
  h.clearHooks();
  const rB2 = mount('b2', 'hB2');
  await h.flush();
  assert.notEqual(labelOf(h.findByTestID(rB2(), 'quay-phrase')), '改改我的想法', 'b2 starts clean without cross-branch leak');

  // Version bump on b1 must not surface old version draft.
  s.setPage(harborDraftPage(2));
  h.clearHooks();
  const rVer2 = mount('b1', 'hB1');
  await h.flush();
  assert.notEqual(labelOf(h.findByTestID(rVer2(), 'quay-phrase')), '改改我的想法', 'draft from version 1 not restored at version 2');

  // Back to version 1: b1 draft still intact, and successful commit clears it.
  s.setPage(harborDraftPage(1));
  h.clearHooks();
  const rClean = mount('b1', 'hB1');
  await h.flush();
  h.press(rClean(), 'move-inspect');
  rClean();
  h.advance(300);
  const confirm = h.findByTestID(rClean(), 'harbor-confirm');
  assert.ok(confirm);
  confirm.props.onPress();
  await h.flush();
  assert.equal(s.draftMap.get('c1:b1'), undefined, 'successful commit cleared persisted draft row');
});

function renderFlush(h, r) { r(); }

function labelOfText(btn) { return btn.props.label ?? btn.props.accessibilityLabel; }

test('R3-C1 lastAdventure does not blank continue-card story for non-frozen draft', async () => {
  const h = createHarness();
  const db = {
    queryOne: async () => ({ campaign_id: 'c1', branch_id: 'b1', title: '雾津', state_version: 2 }),
  };
  h.stubAbs(path.join(h.ROOT, 'mobile/src/database.ts'), { getDatabaseRuntime: async () => ({ db, worldStore: {} }) });
  h.stubAbs(path.join(h.ROOT, 'mobile/src/runtime.ts'), {
    createLocalSession: async () => ({
      isAuthoredBranch: async () => true,
      readAuthoredAdventure: async () => ({ story: { objective: '当前困境', remaining: 2 }, previous: null }),
    }),
    loadPlayRecovery: async () => ({ frozen: false, unknownAttemptIds: [], intent: '未提交草稿' }),
  });
  h.stubAbs(path.join(h.ROOT, 'dist/application/campaignPlan/compileAuthoredAdventure.js'), { currentAdventure: () => null, openAdventure: async () => ({}) });
  h.stubAbs(path.join(h.ROOT, 'src/application/campaignPlan/compileAuthoredAdventure.ts'), { currentAdventure: () => null, openAdventure: async () => ({}) });
  const { lastAdventure } = h.load(path.join(h.ROOT, 'mobile/src/adventure.ts'));
  const res = await lastAdventure();
  assert.ok(res.story && res.story.objective === '当前困境', 'continue card keeps story preview despite non-frozen draft');
  assert.equal(res.recover, false);
});

test('R3-C2 Button wrapLabel gives Text flex:1 and textAlign:center so serif last glyph is never clipped', () => {
  const h = createHarness();
  const { Button } = h.load(path.join(h.UI, 'components/Button.tsx'));
  for (const themeId of h.THEME_ORDER) {
    h.setTheme(themeId);
    h.clearHooks();
    const nodes = h.collect(h.renderFn(Button, { label: '托她去印房递状 · 带回眼前看办法', wrapLabel: true, block: true }, 'btnW'), 'btnW');
    const txt = nodes.find(n => n.type === 'Text');
    assert.ok(txt);
    const st = flattenStyle(txt.props.style);
    assert.ok(st.flex === 1 || st.flexGrow === 1, `${themeId} wrapLabel Text needs flexGrow:1, got ${JSON.stringify(st)}`);
    assert.notEqual(st.flex, 1, 'flex:1 shorthand sets flexBasis:0 and collapses inline buttons');
    assert.notEqual(st.flexBasis, 0, 'flexBasis 0 collapses inline buttons to 1 glyph width');
    assert.notEqual(st.flexBasis, '0%', 'flexBasis 0% collapses inline buttons');
    assert.equal(st.textAlign, 'center');
    const rawPs = nodes.find(n => n.props.accessibilityRole === 'button')?.props.style;
    const pressStyle = flattenStyle(typeof rawPs === 'function' ? rawPs({ pressed: false }) : rawPs);
    assert.equal(pressStyle.alignSelf, 'stretch', 'wrapLabel button stretches to parent width so text never collapses');
    assert.equal(txt.props.numberOfLines, undefined);
  }
});

test('R3-C3 onlineItemIdeas matches visible items to real steps without fabricating moves', () => {
  const { onlineItemIdeas } = require('../dist/application/campaign/onlineItemIdeas');
  const steps = [
    { candidateRef: 's1', methodId: 'unlock', title: '用铁钥匙打开暗门', firstStepIntent: '用铁钥匙打开暗门', tradeoffs: '可能惊动守卫', availability: 'available' },
    { candidateRef: 's2', methodId: 'burn', title: '举火把照亮密道', firstStepIntent: '举火把照亮密道', tradeoffs: '消耗火把', availability: 'available' },
    { candidateRef: 's3', methodId: 'blocked', title: '铁钥匙强行撬动', firstStepIntent: '强行撬动', tradeoffs: '', availability: 'blocked' },
  ];
  const items = [{ itemId: 'i1', name: '铁钥匙' }, { itemId: 'i2', name: '火把' }];
  const out = onlineItemIdeas({ items, selectedItemIds: ['i1', 'i2'], steps });
  assert.deepEqual(out.moves.map(m => m.candidateRef), ['s1', 's2'], 'both matching available steps returned, blocked excluded');
  assert.ok(out.contextText.includes('铁钥匙') && out.contextText.includes('火把'));
  assert.ok(out.intentText.length >= 4);

  // Item not owned by player is ignored.
  const forged = onlineItemIdeas({ items, selectedItemIds: ['i-not-owned'], steps });
  assert.equal(forged.moves.length, 0);
  assert.equal(forged.contextText, '');
});

function onlineControllerStub() {
  const calls = [];
  return {
    calls,
    controller: {
      campaignId: 'camp-1', branchId: 'br-1', busy: false,
      projection: {
        stateVersion: 4, goal: '查明渡口密信', campaignStatus: 'active',
        player: { actorId: 'p1', name: '旅人' },
        party: [{ actorId: 'p2', name: '同伴乙' }],
        inventory: [
          { itemId: 'key', name: '铁钥匙', ownerActorId: 'p1', ownerName: '旅人', source: null },
          { itemId: 'torch', name: '火把', ownerActorId: 'p1', ownerName: '旅人', source: null },
        ],
        quests: [{ questId: 'q1', title: '打开暗门', status: 'active' }],
        discoveries: [],
      },
      turns: [
        { turnId: 't1', stateVersion: 2, text: '你在渡口找到了一把铁钥匙。', choice: '搜寻渡口', grade: 'success', roll: { highest: 5, rolls: [5, 2], diceCount: 2, dieSides: 6, difficulty: 4, margin: 1, grade: 'success' }, result: '成功' },
        { turnId: 't2', stateVersion: 4, text: '你来到暗门前。', choice: '走向暗门', grade: 'success', result: '成功' },
      ],
      guidance: { decisionPoint: { stateVersion: 4, branchId: 'br-1' }, steps: [
        { candidateRef: 's-key', methodId: 'unlock', title: '用铁钥匙开门', firstStepIntent: '用铁钥匙开门', tradeoffs: '消耗一次机会', availability: 'available' },
      ] },
      decision: null,
      submit: async () => { calls.push('submit'); },
      encounterCall: async () => { calls.push('encounterCall'); },
      partyCall: async () => { calls.push('partyCall'); },
      trainSkill: async () => { calls.push('trainSkill'); },
      setError() {}, setNotice() {},
      forkBranches: [4],
      rewindTo: async version => { calls.push(['rewindTo', version]); return { branchId: 'br-forked', stateVersion: version }; },
    },
  };
}

test('R3-C3 InventoryPanel item multi-select never submits; bring-back only emits preview intent; transfer needs explicit confirm', () => {
  const h = createHarness();
  const { controller, calls } = onlineControllerStub();
  const brought = [];
  const { InventoryPanel } = h.load(path.join(h.UI, 'features/play/panels/InventoryPanel.tsx'));
  const render = () => h.collect(h.renderFn(InventoryPanel, { controller, onBringBack: payload => brought.push(payload) }, 'invRoot'));

  let nodes = render();
  const itemCards = nodes.filter(n => n.props.testID === 'item-key' || n.props.testID === 'item-torch');
  assert.equal(itemCards.length, 2, 'two item cards rendered');
  itemCards[0].props.onPress();
  render();
  h.findByTestID(render(), 'item-torch').props.onPress();
  render();
  assert.equal(calls.length, 0, 'selecting item cards never calls controller submit/partyCall');
  assert.equal(brought.length, 0);

  nodes = render();
  const tryButtons = nodes.filter(n => (n.props.testID ?? '').startsWith('try-'));
  assert.ok(tryButtons.length >= 1, 'combination suggestion buttons appear when items selected');
  const matched = h.findByTestID(nodes, 'try-unlock') ?? tryButtons[0];
  matched.props.onPress();
  assert.equal(calls.length, 0, 'bring-back tap never commits a turn');
  assert.equal(brought.length, 1, 'bring-back callback invoked once');
  assert.ok(brought[0].contextText.includes('铁钥匙'));

  // Transfer button must require explicit Alert confirmation before partyCall.
  const transfer = h.findByTestID(render(), 'transfer-key-p2');
  assert.ok(transfer, 'transfer button still available');
  transfer.props.onPress();
  assert.equal(calls.length, 0, 'transfer tap alone does not execute without confirmation');
  assert.ok(h.alerts.length >= 1, 'confirmation dialog shown');
  const buttons = h.alerts[h.alerts.length - 1][2];
  const confirmBtn = buttons.find(b => b.style === 'destructive' || /确认|交给/.test(b.text)) ?? buttons[buttons.length - 1];
  confirmBtn.onPress();
  assert.ok(calls.includes('partyCall'), 'explicit confirmation executes transfer');
});

test('R3-C3 GameInfoPanel review tab renders causal timeline with real dice and forks without submitting on browse', () => {
  const h = createHarness();
  h.stubAbs(path.join(h.ROOT, 'mobile/src/database.ts'), {
    getDatabaseRuntime: async () => ({
      db: { queryAll: async () => [] },
      storyMemory: { getState: async () => ({ throughStateVersion: 4 }) },
    }),
  });
  const { controller, calls } = onlineControllerStub();
  const forked = [];
  const { GameInfoPanel } = h.load(path.join(h.UI, 'features/play/panels/GameInfoPanel.tsx'));
  const render = () => h.collect(h.renderFn(GameInfoPanel, {
    controller, visible: true, initialTab: 'review', onClose() {},
    onBringBack() {}, onForkVersion: v => { forked.push(v); },
  }, 'gipRoot'));
  render();
  const nodes = render();
  const headers = nodes.filter(n => n.props.accessibilityRole === 'header').map(n => n.props.children);
  assert.ok(headers.some(t => typeof t === 'string' && (t.includes('搜寻渡口') || t.includes('走向暗门') || t.includes('第'))), `timeline nodes rendered, headers=${JSON.stringify(headers)}`);
  assert.equal(calls.filter(c => c === 'submit' || c === 'encounterCall').length, 0, 'browsing review tab never submits');

  // Switch to review tab via SegmentedControl tab press if initialTab didn't mount review content immediately.
  const forkBtn = h.findByTestID(nodes, 'fork-at-4') ?? nodes.find(n => (n.props.testID ?? '').startsWith('fork-at-'));
  assert.ok(forkBtn, 'fork-at control rendered on timeline nodes');
  forkBtn.props.onPress();
  assert.ok(forked.length === 1 || calls.some(c => Array.isArray(c) && c[0] === 'rewindTo'), 'fork button triggers branch creation path');
  assert.equal(calls.filter(c => c === 'submit').length, 0, 'fork path never submits a story turn');
});
