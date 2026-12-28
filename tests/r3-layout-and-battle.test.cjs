'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createHarness } = require('./helpers/r3UiHarness.cjs');

function flattenStyle(style) {
  if (!style) return {};
  if (Array.isArray(style)) return Object.assign({}, ...style.map(flattenStyle));
  return style && typeof style === 'object' ? style : {};
}

test('R3-B stageBudget and dockRatio match V2 plan §3.1 ranges', () => {
  const h = createHarness();
  h.stub('features/story/StageParticles.tsx', { StageParticles: () => null });
  const { stageBudget } = h.load(path.join(h.UI, 'features/story/DynamicStage.tsx'));
  const { dockRatio } = h.load(path.join(h.UI, 'features/story/ThumbActionDock.tsx'));

  for (const [w, hh] of [[360, 640], [360, 720], [390, 844], [412, 915]]) {
    const normal = stageBudget(hh, 1.0, false);
    const compact = stageBudget(hh, 1.0, true);
    if (hh === 640) { assert.ok(normal >= 140 && normal <= 156, `640 normal ${normal}`); }
    else if (hh === 720) { assert.ok(normal >= 188 && normal <= 205, `720 normal ${normal}`); }
    else { assert.ok(normal >= 225 && normal <= 255, `${hh} normal ${normal}`); }
    assert.equal(compact, hh >= 800 ? 58 : 56, `${hh} compact`);
    const n13 = stageBudget(hh, 1.3, false);
    assert.ok(n13 >= 132 && n13 <= 150, `${hh}@1.3 normal ${n13}`);
    assert.equal(stageBudget(hh, 1.3, true), 60);
    assert.equal(stageBudget(hh, 2.0, false), 68);
    assert.equal(stageBudget(hh, 2.0, true), 64);

    const capNormal = dockRatio(hh, 1.0, { expanded: false });
    const capLimit = hh < 700 ? 0.48 : hh < 800 ? 0.46 : 0.44;
    assert.ok(capNormal <= capLimit, `${hh}@1.0 dockRatio ${capNormal} > §3.1 cap ${capLimit}`);
    assert.ok(dockRatio(hh, 1.3, { expanded: false }) <= 0.48, `${hh}@1.3 dockRatio <=0.48`);
  }
});

// Load TS pure module via harness transpiler for CommonJS compatibility without ts-node.
function loadSpaceBudget() {
  const fs = require('node:fs');
  const ts = require('typescript');
  const file = path.join(__dirname, '..', 'mobile/src/ui/features/story/spaceBudget.ts');
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  new Function('exports', 'require', code)(exports, require);
  return exports;
}

test('R3-B computeSpaceBudget invariant across sizes, fonts, keyboard, battle, expanded, measured stage', () => {
  const { computeSpaceBudget } = loadSpaceBudget();
  const stageMod = (() => { const h2 = createHarness(); return h2.load(path.join(h2.UI, 'features/story/DynamicStage.tsx')); })();
  const dockMod = (() => { const h2 = createHarness(); return h2.load(path.join(h2.UI, 'features/story/ThumbActionDock.tsx')); })();
  for (const hh of [640, 720, 844, 915]) for (const f of [1, 1.3, 2]) for (const c of [true, false]) {
    assert.equal(stageMod.stageBudget(hh, f, c), loadSpaceBudget().stageBudget(hh, f, c), 'stageBudget single-source parity');
  }
  for (const hh of [640, 720, 844, 915]) for (const f of [1, 1.3, 2]) {
    assert.equal(dockMod.dockRatio(hh, f, {}), loadSpaceBudget().dockRatio(hh, f, {}), 'dockRatio single-source parity');
  }
  for (const [w, hh] of [[360, 640], [360, 720], [390, 844], [412, 915]]) {
    for (const f of [1.0, 1.3, 1.6, 2.0]) {
      for (const kb of [false, true]) {
        for (const battle of [false, true]) {
          for (const expanded of [false, true]) {
            for (const editing of [false, true]) {
              for (const contentH of [240, 320, 420, 500, 560, 592, 660, 760, 840]) {
                const b = computeSpaceBudget({
                  contentHeight: contentH, windowHeight: hh, fontScale: f,
                  battle, expanded, editing, keyboardVisible: kb, reviewing: false,
                });
                if (b.flow) {
                  assert.equal(f >= 1.6, true, 'flow only at fontScale >=1.6');
                  assert.equal(b.dockMaxHeight, undefined, 'flow dock is naturally scrolled, not height-locked');
                  assert.equal(b.boardMaxHeight, undefined, 'flow battle board not maxHeight-clipped');
                } else {
                  assert.equal(f < 1.6, true);
                  assert.ok(b.dockMaxHeight >= 120, `dockMaxHeight ${b.dockMaxHeight} >= 120 for H=${contentH} f=${f}`);
                  assert.ok(b.theaterMinHeight >= 40, 'positive theater floor');
                  if (!kb && !editing && contentH >= 460) {
                    assert.ok(b.theaterMinHeight >= 116, `theaterMinHeight ${b.theaterMinHeight} >= 4 lines (116dp)`);
                  }
                  if (battle) assert.ok(b.boardMaxHeight >= 48, 'board viewport floor');
                  // Worst-case stage occupancy must never push dock into bottom safe area.
                  const worstStage = b.measuredStageForBudget ?? b.estimatedStageHeight ?? b.stageMaxHeight;
                  assert.ok(worstStage + b.theaterMinHeight + b.dockMaxHeight <= contentH + 1, `overflow: stage ${worstStage} + theater ${b.theaterMinHeight} + dock ${b.dockMaxHeight} > H ${contentH} (f=${f} battle=${battle} kb=${kb} expanded=${expanded})`);
                  // And with measuredStage passed, dock max must be recomputed so measured + theater + dock <= contentH.
                  const mStage = Math.min(worstStage, contentH - b.theaterMinHeight - 120);
                  const b2 = computeSpaceBudget({
                    contentHeight: contentH, windowHeight: hh, fontScale: f,
                    battle, expanded, editing, keyboardVisible: kb, reviewing: false,
                    measuredStageHeight: mStage,
                  });
                  if (mStage + b2.theaterMinHeight + 120 <= contentH) {
                    assert.ok(mStage + b2.theaterMinHeight + b2.dockMaxHeight <= contentH + 1, `measured stage overflow: ${mStage} + ${b2.theaterMinHeight} + ${b2.dockMaxHeight} > ${contentH}`);
                  }
                }
              }
            }
          }
        }
      }
    }
  }
});

function sampleEncounter() {
  return {
    status: 'active', encounterId: 'enc-1', stateVersion: 4, round: 2,
    currentActorId: 'actor-player', currentActorIsPlayer: true,
    initiative: ['actor-player', 'tpl-guard-h1', 'tpl-scout-h2'],
    actors: [
      { actorId: 'actor-player', name: 'LuXing', side: 'party', zoneId: '空地', hp: 8, maxHp: 10, conditions: [], actedThisRound: false, movedThisRound: false },
      { actorId: 'tpl-guard-h1', name: '巡夜打手', side: 'hostile', zoneId: '空地', hp: 6, maxHp: 8, conditions: [], actedThisRound: false, movedThisRound: false },
      { actorId: 'tpl-scout-h2', name: '持刃暗哨', side: 'hostile', zoneId: '巷口', hp: 6, maxHp: 6, conditions: [], actedThisRound: false, movedThisRound: false },
    ],
    zones: [
      { zoneId: '空地', exits: ['巷口'] },
      { zoneId: '巷口', exits: ['空地', '门外'] },
    ],
  };
}

test('R3-B CombatantCard uses >=13/20 note type, 48dp targets and uncut HP label across themes', () => {
  const h = createHarness();
  const { CombatantCard } = h.load(path.join(h.UI, 'features/play/encounter/CombatantCard.tsx'));
  for (const themeId of ['ink', 'fantasy', 'manga', 'scifi']) {
    h.setTheme(themeId);
    h.setDims({ width: 360, height: 640, fontScale: 2.0 });
    h.clearHooks();
    const actor = sampleEncounter().actors[1];
    const nodes = h.collect(h.renderFn(CombatantCard, { actor, slot: 1, locked: true, onInfo() {}, onSelect() {} }, 'pawn1'));
    const pawn = h.findByTestID(nodes, 'pawn-tpl-guard-h1');
    assert.ok(pawn && pawn.props.minHeight !== 0);
    const pawnStyle = flattenStyle(pawn.props.style);
    assert.ok(pawnStyle.minHeight >= 48, `${themeId} pawn minHeight ${pawnStyle.minHeight}`);
    for (const t of nodes.filter(n => n.type === 'Text')) {
      const st = flattenStyle(t.props.style);
      assert.ok((st.fontSize ?? 0) >= 13 && (st.lineHeight ?? 0) >= 20, `${themeId} pawn text size ${st.fontSize}/${st.lineHeight} < 13/20`);
      assert.notEqual(t.props.numberOfLines, 1, `${themeId} HP label must not be single-line ellipsized`);
    }
  }
});

test('R3-B CombatActions puts selected-zone move/dash confirmation above 2x2 grid and uses >=13/20 notes', () => {
  const h = createHarness();
  const { CombatActions } = h.load(path.join(h.UI, 'features/play/encounter/CombatActions.tsx'));
  const enc = sampleEncounter();
  const controller = {
    campaignId: 'c', branchId: 'b', encounter: enc, busy: false,
    combat: {
      target: enc.actors[1], disabledAlly: null,
      movementOptions: [{ actor: enc.actors[0], zone: enc.zones[1] }],
      dashZones: [enc.zones[1]], joinable: [],
      requestId: (a, s) => `${a}-${s}`,
    },
    encounterCall() {},
  };
  const nodes = h.collect(h.renderFn(CombatActions, { controller, zoneId: '巷口', onCancel() {}, onAttack() {} }, 'ca1'));
  const ids = nodes.map(n => n.props.testID).filter(Boolean);
  const moveIdx = ids.findIndex(id => id.startsWith('combat-move-'));
  const dashIdx = ids.findIndex(id => id.startsWith('combat-dash-'));
  const attackIdx = ids.indexOf('combat-attack');
  assert.ok(moveIdx >= 0 && dashIdx >= 0, `move and dash buttons rendered: ${ids}`);
  assert.ok(moveIdx < attackIdx && dashIdx < attackIdx, 'move/dash confirmation sits above attack grid');
  assert.ok(ids.includes('combat-zone-cancel') || ids.includes('combat-cancel-zone') || nodes.some(n => n.type === 'Pressable' && n.props.accessibilityLabel?.includes('取消')), 'cancel zone control present');
  // 2x2 grid: attack and rescue (or disabled rescue cell) share one row wrapper so two sit side-by-side.
  const attackNode = nodes.find(n => n.props.testID === 'combat-attack');
  assert.ok(attackNode);
  const rowContainers = nodes.filter(n => Array.isArray(n.props.style) && n.props.style.some(s => s?.flexDirection === 'row' && s?.flexWrap === 'wrap') || (n.props.style && !Array.isArray(n.props.style) && n.props.style.flexDirection === 'row' && n.props.style.flexWrap === 'wrap'));
  const pairRows = nodes.filter(n => (n.props.testID || '').startsWith('combat-grid-row-'));
  assert.ok(pairRows.length >= 1, 'explicit combat-grid-row containers used for deterministic 2x2 layout');
  for (const t of nodes.filter(n => n.type === 'Text')) {
    const st = flattenStyle(t.props.style);
    assert.ok((st.fontSize ?? 0) >= 13 && (st.lineHeight ?? 0) >= 20, `CombatActions text ${st.fontSize}/${st.lineHeight} < 13/20`);
  }
});

test('R3-B EncounterHud respects explicit maxHeight and flow (no forced >=196dp cap)', () => {
  const h = createHarness();
  const { EncounterHud } = h.load(path.join(h.UI, 'features/play/encounter/EncounterHud.tsx'));
  const enc = sampleEncounter();
  const controller = {
    encounter: enc, hits: [], busy: false,
    combat: { target: enc.actors[1], movementOptions: [], dashZones: [] },
  };
  const bounded = h.collect(h.renderFn(EncounterHud, { controller, onZone() {}, onSelectActor() {}, maxHeight: 170 }, 'eh1'));
  const bBoard = bounded.find(n => n.props.testID === 'battle-board');
  assert.equal(flattenStyle(bBoard.props.style).maxHeight, 170, 'explicit maxHeight 170 honored (not raised to 196)');

  h.clearHooks();
  const flow = h.collect(h.renderFn(EncounterHud, { controller, onZone() {}, onSelectActor() {}, flow: true }, 'eh2'));
  const fBoard = flow.find(n => n.props.testID === 'battle-board');
  assert.equal(flattenStyle(fBoard.props.style).maxHeight, undefined, 'flow battle board has no maxHeight clip');
});

test('R3-B PlayScreen at 360x640 @2.0 battle uses single natural flow; @1.0 bounds dock maxHeight with theater floor', () => {
  for (const [fontScale, expectFlow] of [[2.0, true], [1.0, false]]) {
    const h = createHarness({ dims: { width: 360, height: 640, fontScale }, insets: { top: 24, bottom: 24, left: 0, right: 0 }, performanceScale: 0 });
    h.stub('features/play/CampaignProgressCard.tsx', { CampaignProgressCard: props => h.jsx('CampaignProgressCard', props), useCampaignProgress: () => null });
    h.stub('features/play/panels/GameInfoPanel.tsx', { GameInfoPanel: () => null });
    h.stub('theme/ThemeContext.tsx', {
      useTheme: () => ({ theme: h.THEMES.manga, themeId: 'manga', globalThemeId: 'manga', themeIdForWorld: () => 'manga', themeForWorld: () => h.THEMES.manga }),
      ThemeScope: props => h.jsx(h.React.Fragment, { children: props.children }),
      ScanlineOverlay: () => null,
      THEMES: h.THEMES,
    });
    h.stub('theme/index.ts', {
      useTheme: () => ({ theme: h.THEMES.manga, themeId: 'manga', globalThemeId: 'manga', themeIdForWorld: () => 'manga', themeForWorld: () => h.THEMES.manga }),
      THEMES: h.THEMES,
    });
    const enc = sampleEncounter();
    const controller = {
      campaignId: 'c', branchId: 'b', turns: [], intent: '', busy: false, error: null, notice: null,
      recovery: null, encounter: enc, pendingBeat: null, hits: [], guidance: null, decision: null,
      projection: { campaignStatus: 'active', stateVersion: 1, worldId: 'w', quests: [], party: [], discoveries: [], title: '合成', clockSeconds: 0 },
      sceneEncounterOptions: [],
      combat: { target: enc.actors[1], movementOptions: [], dashZones: [], joinable: [], requestId: () => 'r', disabledAlly: null },
      lockTarget() {}, setError() {}, setNotice() {}, onChangeIntent() {}, setIntent() {}, submit: async () => {},
      submitGuidanceStep() {}, refresh: async () => {},
    };
    h.stub('features/play/hooks/usePlayController.ts', { usePlayController: () => controller });
    const { PlayScreen } = h.load(path.join(h.UI, 'screens/PlayScreen.tsx'));
    const render = () => h.collect(h.renderFn(PlayScreen, {}, 'playRoot'));
    const nodes = render();
    const docks = nodes.filter(n => n.props.testID === 'play-dock');
    assert.ok(docks.length >= 1, `play-dock present at fontScale=${fontScale}`);
    const dockScrolls = docks.filter(n => n.type === 'ScrollView');
    if (expectFlow) {
      // Flow: play-dock is NOT a nested vertical ScrollView; all content is inside one outer flow ScrollView.
      assert.equal(dockScrolls.length, 0, 'at 2.0x play-dock is plain flow content inside outer ScrollView');
      const submit = h.findByTestID(nodes, 'play-submit');
      assert.ok(submit, 'play-submit rendered in flow');
      // Outer ScrollView wraps both NarrativeFeed/turns area and play-dock (ancestor order in flattened nodes: find ScrollView containing play-dock before it).
      const dockPos = nodes.indexOf(docks[0]);
      const outerScrollIdx = nodes.findIndex(n => n.type === 'ScrollView' && n.props.testID === 'play-flow-scroll');
      assert.ok(outerScrollIdx >= 0 && outerScrollIdx < dockPos, 'single outer play-flow-scroll wraps stage/theater/dock');
      const board = nodes.find(n => n.props.testID === 'battle-board');
      assert.ok(board, 'battle board present');
      assert.equal(flattenStyle(board.props.style).maxHeight, undefined, '2.0x battle board not fixed-height clipped');
    } else {
      assert.ok(dockScrolls.length >= 1, 'non-flow play-dock scrolls internally');
      // Find dock container that constrains maxHeight above bottom safe area.
      const bounded = nodes.filter(n => {
        const st = flattenStyle(n.props.style);
        return st.maxHeight && st.maxHeight > 0 && n === dockScrolls[0] || false;
      });
      // Walk all Views with maxHeight and find one that wraps play-dock: use direct prop check on ThumbActionDock output.
      const dockWrappers = nodes.filter(n => {
        const st = flattenStyle(n.props.style);
        return st.maxHeight !== undefined && st.maxHeight <= Math.round(640 * 0.55);
      });
      assert.ok(dockWrappers.length >= 1, 'ThumbActionDock has bounded maxHeight for non-flow battle');
      const board = nodes.find(n => n.props.testID === 'battle-board');
      assert.ok(board && flattenStyle(board.props.style).maxHeight <= 200, 'non-flow short-screen battle board maxHeight bounded to leave theater + dock room');
    }
  }
});
