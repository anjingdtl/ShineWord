'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  buildBookRegistry,
  BOOK_REGISTRY_VERSION,
} = require('../dist/application/world/bookRegistry');
const {
  splitSegmentBodyIntoWindows,
} = require('../dist/application/worldBuild/txtDocumentAgent');
const { estimateTokens } = require('../dist/application/worldBuild/groupPlanner');
const { modelBudgetFromProfile } = require('../dist/application/worldBuild/profileModelBudget');
const { freezeRunConfig, providerProfileFromFrozen } = require('../dist/application/worldBuild/runConfig');

function makeRegistryStore(existingJob) {
  let job = existingJob ?? null;
  const upserts = [];
  return {
    upserts,
    getJob: () => job,
    worldStore: {
      getJob: async () => job,
      upsertJob: async value => { job = value; },
      upsertEntity: async value => { upserts.push(value); },
    },
    currentJob: () => job,
  };
}

test('R3-F1 registry keeps people sharing a generic title and same-name people with distinct keys separate', async () => {
  const store = makeRegistryStore();
  const result = await buildBookRegistry({
    worldStore: store.worldStore,
    worldId: 'w-merge',
    modelFingerprint: 'm',
    contentHash: 'h-merge',
    createdAt: '2026-12-24T00:00:00Z',
    segmentBody: '[S1 北渡]\n北渡陈青与南渡周白都被称为掌柜，另有北村王五与南村王五。',
    complete: async () => ({
      text: JSON.stringify({
        entities: [
          { key: '陈青', type: 'character', name: '陈青', aliases: ['掌柜'] },
          { key: '周白', type: 'character', name: '周白', aliases: ['掌柜', '老板'] },
          { key: '北村王五', type: 'character', name: '王五', aliases: [] },
          { key: '南村王五', type: 'character', name: '王五', aliases: [] },
        ],
      }),
    }),
  });
  assert.equal(result.entities.length, 4, 'four distinct people must all survive');
  assert.equal(store.upserts.length, 4);
  assert.equal(new Set(store.upserts.map(e => e.entityId)).size, 4, 'four distinct entityIds');
  const chen = result.entities.find(e => e.name === '陈青');
  assert.ok(chen && !chen.aliases.includes('周白'), 'other person name must never enter aliases');
});

test('R3-F1 registry merges genuine cross-window aliases and repeated keys and upserts once per entity', async () => {
  const seg = n => `[S${n} 第${n}章]\n` + '河水向东流去渡口灯火渐明。'.repeat(40);
  const body = [seg(1), seg(2), seg(3)].join('\n\n');
  const split = splitSegmentBodyIntoWindows(body, 1024);
  assert.ok(split.length >= 3, `expected >=3 windows for forced multi-window test, got ${split.length}`);

  const store = makeRegistryStore();
  const prompts = [];
  let calls = 0;
  const result = await buildBookRegistry({
    worldStore: store.worldStore,
    worldId: 'w-alias',
    modelFingerprint: 'm',
    contentHash: 'h-alias',
    createdAt: '2026-12-24T00:00:00Z',
    segmentBody: body,
    maxSingleWindowTokens: 1024,
    complete: async req => {
      calls += 1;
      prompts.push(req.user);
      if (calls === 1) {
        return { text: JSON.stringify({ entities: [{ key: '陈青', type: 'character', name: '陈青', aliases: ['青哥'] }] }) };
      }
      if (calls === 2) {
        // Window 2 knows him by alias `青哥` and explicitly lists `陈青` as alias.
        return { text: JSON.stringify({ entities: [{ key: '青哥', type: 'character', name: '青哥', aliases: ['陈青'] }] }) };
      }
      // Later window repeats key 陈青 and introduces 周白 who also has alias 掌柜.
      return {
        text: JSON.stringify({
          entities: [
            { key: '陈青', type: 'character', name: '陈青', aliases: ['青哥'] },
            { key: '周白', type: 'character', name: '周白', aliases: ['掌柜'] },
          ],
        }),
      };
    },
  });
  assert.ok(prompts[1].includes('陈青:character'), 'rolling memory carried into window 2');
  assert.equal(result.entities.length, 2, '青哥 and 陈青 merged once, 周白 kept separate');
  assert.equal(store.upserts.length, 2, 'one upsert per distinct entity');
  const chen = result.entities.find(e => e.entityKey === '陈青');
  assert.ok(chen.aliases.includes('青哥'));
});

test('R3-F1 stale registry-1 checkpoints with merged people are not reused; fixed checkpoint reuses with 0 requests', async () => {
  const now = '2026-12-24T00:00:00Z';
  const staleJob = {
    worldId: 'w-cp',
    jobId: 'job-registry-w-cp',
    kind: 'rule_mapping',
    targetId: null,
    status: 'done',
    attempts: 1,
    contentHash: 'h-cp',
    extractorVersion: 'book-registry-1',
    modelFingerprint: 'm',
    usageJson: null,
    resultJson: JSON.stringify({ entities: [{ entityKey: '陈青', type: 'character', name: '陈青', aliases: ['掌柜', '周白'] }] }),
    error: null,
    createdAt: now,
    updatedAt: now,
  };
  const store = makeRegistryStore(staleJob);
  let calls = 0;
  const run = () => buildBookRegistry({
    worldStore: store.worldStore,
    worldId: 'w-cp',
    modelFingerprint: 'm',
    contentHash: 'h-cp',
    createdAt: now,
    segmentBody: '[S1 北渡]\n陈青与周白。\n[S2 南渡]\n两人隔河。',
    complete: async () => {
      calls += 1;
      return {
        text: JSON.stringify({
          entities: [
            { key: '陈青', type: 'character', name: '陈青', aliases: ['掌柜'] },
            { key: '周白', type: 'character', name: '周白', aliases: ['掌柜'] },
          ],
        }),
      };
    },
  });
  const first = await run();
  assert.equal(first.reused, false, 'stale buggy checkpoint must be recomputed');
  assert.equal(first.entities.length, 2);
  assert.notEqual(BOOK_REGISTRY_VERSION, 'book-registry-1');
  assert.equal(store.currentJob().extractorVersion, BOOK_REGISTRY_VERSION);

  const second = await run();
  assert.equal(second.reused, true, 'fixed checkpoint reused');
  assert.equal(second.entities.length, 2);
  assert.equal(calls, 1, 'checkpoint reuse made zero extra model calls');
});

test('R3-F1 splitSegmentBodyIntoWindows includes header and newlines in budget and is lossless/ordered', () => {
  const input = '[S1 第十章 渡口夜雨]\n' + '甲'.repeat(1023);
  const split = splitSegmentBodyIntoWindows(input, 1024);
  assert.ok(split.length >= 2, '1033 tokens must exceed 1024 budget and split');
  for (const w of split) {
    assert.ok(w.estimatedTokens <= 1024, `window ${w.ord} estimated ${w.estimatedTokens} > 1024`);
    assert.equal(w.estimatedTokens, estimateTokens(w.body));
  }
  assert.equal(split.map(w => w.body).join(''), input, 'exact original string reconstructed');
  assert.deepEqual(split.map(w => w.ord), split.map((_, i) => i));

  const hard = [
    '[S1 第一章 北风渡口的漫长标题测试行]\n' + '北风卷雪。'.repeat(160),
    '[S2 第二章]\n' + '短句甲，短句乙。\n\n' + 'x'.repeat(2600) + '🙂🚀\n尾行无换行',
    '[S3 第三章]\n' + '汉字abc123，混排测试。'.repeat(30),
  ].join('\n\n');
  const hardSplit = splitSegmentBodyIntoWindows(hard, 200);
  assert.ok(hardSplit.length >= 10);
  for (const w of hardSplit) {
    assert.ok(w.body.length > 0, 'no empty window');
    assert.ok(w.estimatedTokens <= 200, `hard window ${w.ord} tokens ${w.estimatedTokens} > 200`);
  }
  assert.equal(hardSplit.map(w => w.body).join(''), hard, 'lossless even with long titles, emoji and >limit single lines');
});

test('R3-F1 contextWindowSource distinguishes declared/probed/fallback and survives frozen round-trip', () => {
  const undeclared = {
    id: 'p-fb', name: 'fb', model: 'demo-local-model', endpoint: 'https://example.invalid/v1', keyRef: 'llm.p-fb',
    capabilities: { supportsJson: true, supportsStreaming: false, reportsUsage: true },
  };
  const budgetFb = modelBudgetFromProfile(undeclared);
  assert.equal(budgetFb.contextWindowTokens, 1_048_576, '1M default kept');
  const frozenFb = freezeRunConfig(undeclared, budgetFb);
  assert.equal(frozenFb.contextWindowTokens, 1_048_576);
  assert.equal(frozenFb.contextWindowSource, 'fallback');

  const revivedProfile = providerProfileFromFrozen(frozenFb);
  const refrozen = freezeRunConfig(revivedProfile, modelBudgetFromProfile(revivedProfile));
  assert.equal(refrozen.contextWindowSource, 'fallback', 'fallback label survives providerProfileFromFrozen round-trip');

  const declared = {
    ...undeclared,
    id: 'p-decl',
    capabilities: { ...undeclared.capabilities, contextWindow: 262_144, maxOutputTokens: 32_768 },
  };
  const frozenDecl = freezeRunConfig(declared, modelBudgetFromProfile(declared));
  assert.equal(frozenDecl.contextWindowSource, 'declared');
  assert.equal(frozenDecl.contextWindowTokens, 262_144);

  const frozenProbed = freezeRunConfig(undeclared, budgetFb, { contextWindowSource: 'probed' });
  assert.equal(frozenProbed.contextWindowSource, 'probed');
});
