'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  DEFAULT_CONTEXT_WINDOW_TOKENS,
  DEFAULT_MAX_OUTPUT_TOKENS,
  DEEPSEEK_DEFAULT_MAX_OUTPUT_TOKENS,
  MINIMAX_DEFAULT_MAX_OUTPUT_TOKENS,
  GLM_DEFAULT_MAX_OUTPUT_TOKENS,
  resolveDefaultCapabilitiesForModel,
  findMatchingPresetCaseInsensitive,
  resolveProfileCapabilitiesWithDefaults,
} = require('../dist/application/llm/modelCapabilityDefaults');
const { modelBudgetFromProfile } = require('../dist/application/worldBuild/profileModelBudget');
const { governWorldBuildRequest } = require('../dist/application/worldBuild/llmRequest');
const { estimateTokens } = require('../dist/application/worldBuild/groupPlanner');
const {
  TxtDocumentAgent,
  buildDocumentStructureIndex,
  formatChapterDirectory,
  planAgentReadingWindows,
  createAgentWorkingMemory,
  updateWorkingMemoryFromEntities,
  appendWorkingMemoryDigest,
  serializeWorkingMemory,
  splitSegmentBodyIntoWindows,
} = require('../dist/application/worldBuild/txtDocumentAgent');
const { buildBookRegistry } = require('../dist/application/world/bookRegistry');

// ---------------------------------------------------------------------------
// 1. Default 1M context window & model-matched maxOutputTokens
// ---------------------------------------------------------------------------

test('default capabilities resolve to 1M context and LLM-matched maxOutputTokens (DeepSeek 384K)', () => {
  for (const variant of ['deepseek-flash', 'DeepSeek-Flash', 'DEEPSEEK-R1', 'deepseek-chat']) {
    const caps = resolveDefaultCapabilitiesForModel(variant);
    assert.equal(caps.family, 'deepseek');
    assert.equal(caps.contextWindow, 1_048_576);
    assert.equal(caps.maxOutputTokens, DEEPSEEK_DEFAULT_MAX_OUTPUT_TOKENS);
    assert.equal(caps.maxOutputTokens, 393_216);
    assert.equal(caps.reasoningDialect, 'deepseek');
  }

  const minimax = resolveDefaultCapabilitiesForModel('MiniMax-M3.1-Flash');
  assert.equal(minimax.contextWindow, 1_000_000);
  assert.equal(minimax.maxOutputTokens, MINIMAX_DEFAULT_MAX_OUTPUT_TOKENS);

  const glm = resolveDefaultCapabilitiesForModel('GLM-5.3-Flash');
  assert.equal(glm.contextWindow, 1_048_576);
  assert.equal(glm.maxOutputTokens, GLM_DEFAULT_MAX_OUTPUT_TOKENS);

  const generic = resolveDefaultCapabilitiesForModel('my-local-model');
  assert.equal(generic.contextWindow, DEFAULT_CONTEXT_WINDOW_TOKENS);
  assert.equal(generic.maxOutputTokens, DEFAULT_MAX_OUTPUT_TOKENS);

  // Case-insensitive preset match preserves preset binding on `DeepSeek-Flash`.
  const matched = findMatchingPresetCaseInsensitive(
    [{ id: 'deepseek-v4.1-flash', model: 'deepseek-flash' }],
    'DeepSeek-Flash',
  );
  assert.equal(matched?.id, 'deepseek-v4.1-flash');
});

test('omitted profile capabilities default cleanly while explicit overrides and invalid <=0 values behave strictly', () => {
  const deepseekOmitted = {
    id: 'p1', name: 'DeepSeek', endpoint: 'https://example.invalid/v1',
    model: 'DeepSeek-Flash', keyRef: 'llm.p1', reasoningTier: 'low',
    capabilities: { supportsJson: true, supportsStreaming: false, reportsUsage: true },
  };
  const resolved = resolveProfileCapabilitiesWithDefaults(deepseekOmitted);
  assert.equal(resolved.contextWindow, 1_048_576);
  assert.equal(resolved.maxOutputTokens, 393_216);
  assert.equal(resolved.contextWindowDefaulted, true);
  assert.equal(resolved.maxOutputDefaulted, true);

  // modelBudgetFromProfile and governWorldBuildRequest both succeed with 1M / 384K defaults.
  const budget = modelBudgetFromProfile(deepseekOmitted);
  assert.equal(budget.contextWindowTokens, 1_048_576);
  assert.equal(budget.reasoningDialect, 'deepseek');

  const governed = governWorldBuildRequest({
    request: { role: 'Extractor', system: 'JSON', user: 'hello', maxOutputTokens: 8_192 },
    requestKind: 'world_extract',
    logicalRequestId: 'req-1',
    governance: {
      profile: deepseekOmitted, runId: 'run-1', worldId: 'w-1', modelProfileFingerprint: 'fp-1',
    },
  });
  assert.equal(governed.reasoningTier, 'low');

  // Explicit user override still wins.
  const overridden = resolveProfileCapabilitiesWithDefaults({
    model: 'DeepSeek-Flash',
    capabilities: { contextWindow: 262_144, maxOutputTokens: 32_768 },
  });
  assert.equal(overridden.contextWindow, 262_144);
  assert.equal(overridden.maxOutputTokens, 32_768);

  // Explicit 0 is NOT masked by defaults and still throws.
  assert.throws(() => modelBudgetFromProfile({
    ...deepseekOmitted,
    capabilities: { ...deepseekOmitted.capabilities, contextWindow: 0 },
  }), /contextWindow/);
  assert.throws(() => modelBudgetFromProfile({
    ...deepseekOmitted,
    capabilities: { ...deepseekOmitted.capabilities, maxOutputTokens: 0 },
  }), /maxOutputTokens/);
});

// ---------------------------------------------------------------------------
// 2. Large TXT multi-step planning (2.5M codepoints / 500 chapters -> 0 overflow)
// ---------------------------------------------------------------------------

test('2.5M-codepoint 500-chapter TXT novel plans bounded TOC and zero-overflow reading windows', () => {
  const chapters = [];
  const chunks = [];
  let offset = 0;
  for (let c = 0; c < 500; c += 1) {
    const chapterId = `ch-${c + 1}`;
    const startOffset = offset;
    for (let k = 0; k < 4; k += 1) {
      const charCount = 1_250; // 5,000 cp/chapter -> 2,500,000 cp total (~2.5x larger than 1M!)
      chunks.push({
        chunkId: `${chapterId}-k${k}`,
        chapterId,
        chunkIndex: k,
        startOffset: offset,
        endOffset: offset + charCount,
        charCount,
        contentHash: `h-${c}-${k}`,
      });
      offset += charCount;
    }
    chapters.push({
      chapterId,
      index: c,
      title: `第${c + 1}章 边陲风云`,
      startOffset,
      endOffset: offset,
    });
  }

  const index = buildDocumentStructureIndex(chapters, chunks);
  assert.equal(index.chapterCount, 500);
  assert.equal(index.chunkCount, 2_000);
  assert.equal(index.totalCodePoints, 2_500_000);

  // TOC outline is strictly bounded even for 500 chapters.
  const toc = formatChapterDirectory(index, 1_200);
  assert.ok(estimateTokens(toc) <= 1_260, `TOC tokens ${estimateTokens(toc)} should stay bounded`);

  // Plan windows for 1M DeepSeek model: guarantees zero overflow and 100% chunk coverage.
  const budget = modelBudgetFromProfile({
    model: 'DeepSeek-Flash',
    reasoningTier: 'low',
    capabilities: { supportsJson: true, supportsStreaming: false, reportsUsage: true },
  });
  const windows = planAgentReadingWindows(index, budget);
  assert.ok(windows.length >= 16, `expected >=16 bounded windows for 2.5M book, got ${windows.length}`);
  const covered = windows.flatMap(w => w.chunks);
  assert.equal(covered.length, chunks.length);
  for (const win of windows) {
    assert.ok(win.estimatedInputTokens <= 165_000, `window ${win.windowId} exceeded safe cap: ${win.estimatedInputTokens}`);
  }
});

// ---------------------------------------------------------------------------
// 3. Rolling working memory stays strictly bounded across hundreds of entities
// ---------------------------------------------------------------------------

test('rolling compacted working memory bounds entity table and earlier synopsis tokens', () => {
  const memory = createAgentWorkingMemory();
  for (let step = 0; step < 30; step += 1) {
    const batch = Array.from({ length: 8 }, (_, j) => ({
      entityKey: `人物${step}_${j}`,
      type: 'character',
      name: `人物${step}_${j}`,
      aliases: [`别名${step}_${j}`],
    }));
    updateWorkingMemoryFromEntities(memory, batch);
    appendWorkingMemoryDigest(memory, `第${step + 1}章`, `边陲镇发生了第${step + 1}次重要事件并推进了领地建设。`);
  }
  assert.ok(memory.entities.size <= 120, 'entity table pruned to <=120');
  assert.ok(memory.recentDigests.length <= 12, 'recent digests capped to <=12');
  assert.ok(memory.earlierSynopsis.length > 0 && memory.earlierSynopsis.length <= 1_200, 'older digests compacted');

  const serialized = serializeWorkingMemory(memory, 1_200);
  assert.ok(estimateTokens(serialized) <= 1_260, `serialized memory tokens ${estimateTokens(serialized)} stayed bounded`);
});

// ---------------------------------------------------------------------------
// 4. Full 5-stage TxtDocumentAgent: tools, rolling memory, binary split, reconcile
// ---------------------------------------------------------------------------

function makeInMemorySourceStore(chaptersData) {
  const fullParts = [];
  const chapters = [];
  const chunks = [];
  let offset = 0;
  for (let i = 0; i < chaptersData.length; i += 1) {
    const ch = chaptersData[i];
    const startOffset = offset;
    for (let k = 0; k < ch.chunks.length; k += 1) {
      const text = ch.chunks[k];
      const len = Array.from(text).length;
      chunks.push({
        chunkId: `ch${i + 1}-c${k}`,
        chapterId: `ch${i + 1}`,
        chunkIndex: k,
        startOffset: offset,
        endOffset: offset + len,
        charCount: len,
        contentHash: `hash-${i}-${k}`,
      });
      fullParts.push(text);
      offset += len;
    }
    chapters.push({
      chapterId: `ch${i + 1}`,
      index: i,
      title: ch.title,
      startOffset,
      endOffset: offset,
    });
  }
  const fullChars = Array.from(fullParts.join(''));
  return {
    async getChapters() { return chapters; },
    async getChunks() { return chunks; },
    async readRange(_sourceId, startCp, endCp) {
      return fullChars.slice(startCp, endCp).join('');
    },
  };
}

test('TxtDocumentAgent runs multi-step reading, local tool lookups, auto binary split, and cross-window reconciliation', async () => {
  const pad = '北风吹过边陲镇低矮的城墙与灰暗的石屋，空气中弥漫着煤烟与初雪的寒意。'.repeat(4);
  const store = makeInMemorySourceStore([
    {
      title: '第一章 从今天开始做王子',
      chunks: [
        `罗兰·温布顿睁开眼睛，发现自己站在边陲镇的绞刑架旁。首席骑士卡特·兰尼斯守在身侧。${pad}`,
        `被押上刑场的红发女孩叫安娜，众人称她为女巫。罗兰当场宣布暂缓行刑。${pad}`,
      ],
    },
    {
      title: '第二章 灰堡地牢',
      chunks: [
        `四王子罗兰走入边陲镇地牢，打算亲自审问被囚禁的安娜。${pad}`,
        `守卫提尔打开铁门，罗兰看到安娜指尖燃起了一簇蓝色火焰。${pad}`,
      ],
    },
  ]);

  let toolRequestedOnce = false;
  let overflowSimulatedOnce = false;
  const seenPrompts = [];

  const agent = new TxtDocumentAgent();
  const result = await agent.analyzeDocument({
    sourceStore: store,
    sourceId: 'src-witch',
    worldId: 'world-witch',
    windowOptions: { maxWindowInputTokens: 420, respectArtifactLimit: false },
    reconcileWithLlm: true,
    complete: async request => {
      seenPrompts.push(request);
      // Reconcile pass sees ONLY the compact entity table, never raw novel prose.
      if (request.role === 'WorldMapper') {
        assert.equal(request.user.includes('绞刑架'), false, 'reconcile must not receive raw novel text');
        return {
          text: JSON.stringify({
            merges: [{ canonicalKey: '罗兰·温布顿', type: 'character', aliasKeys: ['四王子'] }],
          }),
        };
      }

      const currentSection = request.user.slice(request.user.indexOf('【当前阅读窗口'));

      // First window (both chunks of Ch.1): simulate context_length overflow once to verify auto binary split!
      if (currentSection.includes('win-0001（') && !overflowSimulatedOnce) {
        overflowSimulatedOnce = true;
        throw new Error('input_too_large: context_length_exceeded');
      }

      // On win-0001-a: return Roland & Carter.
      if (currentSection.includes('绞刑架')) {
        return {
          text: JSON.stringify({
            entities: [
              { key: '罗兰·温布顿', type: 'character', name: '罗兰·温布顿', aliases: ['罗兰'] },
              { key: '卡特·兰尼斯', type: 'character', name: '卡特·兰尼斯', aliases: [] },
            ],
            facts: [
              {
                subject: '罗兰·温布顿',
                predicate: 'current_location',
                value: { location: '边陲镇' },
                segment: 1,
                quote: '发现自己站在边陲镇的绞刑架旁',
              },
              {
                subject: '罗兰·温布顿',
                predicate: 'hallucinated',
                value: { note: 'fake' },
                segment: 1,
                quote: '这句原文里根本不存在',
              },
            ],
            windowSummary: '罗兰在边陲镇绞刑架旁醒来，卡特守卫在旁。',
          }),
        };
      }

      // On win-0001-b: verify rolling working memory carried `罗兰·温布顿`, return Anna.
      if (currentSection.includes('暂缓行刑')) {
        assert.ok(request.user.includes('罗兰·温布顿'), 'rolling memory carried Roland into next window');
        return {
          text: JSON.stringify({
            entities: [
              { key: '安娜', type: 'character', name: '安娜', aliases: ['女巫'] },
            ],
            facts: [
              {
                subject: '安娜',
                predicate: 'role',
                value: { role: '女巫' },
                segment: 1,
                quote: '被押上刑场的红发女孩叫安娜，众人称她为女巫',
              },
            ],
            windowSummary: '罗兰在刑场救下女巫安娜。',
          }),
        };
      }

      // On chapter 2 (win-0002): first ask for local tool lookups (`search_source` + `read_chapter_excerpt`)!
      if (currentSection.includes('灰堡地牢') && !toolRequestedOnce) {
        toolRequestedOnce = true;
        return {
          text: JSON.stringify({
            toolCalls: [
              { tool: 'search_source', query: '卡特', maxMatches: 2 },
              { tool: 'read_chapter_excerpt', chapterIndex: 1, maxChars: 200 },
            ],
          }),
        };
      }

      // Follow-up round after tool execution: verify tool snippets arrived cleanly!
      if (request.followUpUserMessages?.length) {
        const toolMsg = request.followUpUserMessages[0];
        assert.ok(toolMsg.includes('卡特·兰尼斯'), 'search_source returned verbatim snippet');
        assert.ok(toolMsg.includes('从今天开始做王子'), 'read_chapter_excerpt returned chapter 1 excerpt');
        return {
          text: JSON.stringify({
            entities: [
              { key: '四王子', type: 'character', name: '四王子', aliases: [] },
              { key: '提尔', type: 'character', name: '提尔', aliases: [] },
            ],
            facts: [
              {
                subject: '安娜',
                predicate: 'ability',
                value: { ability: '蓝色火焰' },
                segment: 2,
                quote: '罗兰看到安娜指尖燃起了一簇蓝色火焰',
              },
            ],
            windowSummary: '罗兰在地牢见到安娜展示蓝色火焰。',
          }),
        };
      }

      return { text: JSON.stringify({ entities: [], facts: [], windowSummary: '' }) };
    },
  });

  assert.equal(result.metrics.coverageComplete, true);
  assert.equal(result.metrics.splitsPerformed, 1);
  assert.equal(result.metrics.toolCallsExecuted, 2);
  assert.equal(result.metrics.rejectedQuotes, 1, 'hallucinated quote must be dropped');
  assert.equal(result.metrics.reconciled, true);
  assert.equal(result.facts.length, 3);
  // Reconciliation merged `四王子` into `罗兰·温布顿` as an alias!
  const roland = result.entities.find(e => e.entityKey === '罗兰·温布顿');
  assert.ok(roland, 'Roland exists');
  assert.ok(roland.aliases.includes('四王子'), 'alias merged from cross-window reconciliation');
  assert.equal(result.entities.some(e => e.entityKey === '四王子'), false, 'duplicate removed');
});

test('TxtDocumentAgent NEVER splits or auto-replays outcome_unknown failures', async () => {
  const store = makeInMemorySourceStore([
    { title: '第一章', chunks: ['第一段正文内容。', '第二段正文内容。'] },
  ]);
  let calls = 0;
  const agent = new TxtDocumentAgent();
  await assert.rejects(
    () => agent.analyzeDocument({
      sourceStore: store,
      sourceId: 's1',
      worldId: 'w1',
      complete: async () => {
        calls += 1;
        throw new Error('outcome_unknown: provider disconnected after dispatch');
      },
    }),
    /outcome_unknown/,
  );
  assert.equal(calls, 1, 'must never auto-replay outcome_unknown');
});

// ---------------------------------------------------------------------------
// 5. Multi-step windowed buildBookRegistry prevents context overflow
// ---------------------------------------------------------------------------

test('buildBookRegistry automatically switches to multi-step windowed mode when segmentBody exceeds ceiling', async () => {
  const jobs = new Map();
  const storedEntities = new Map();
  const worldStore = {
    async getJob(worldId, jobId) { return jobs.get(`${worldId}:${jobId}`) ?? null; },
    async upsertJob(job) { jobs.set(`${job.worldId}:${job.jobId}`, job); },
    async upsertEntity(entity) { storedEntities.set(entity.entityId, entity); },
  };

  const segments = Array.from({ length: 6 }, (_, i) =>
    `[S${i + 1} 第${i + 1}章]\n${'边陲镇骑士与女巫在雪夜中巡逻城墙，火把照亮矿区入口。'.repeat(25)}`,
  ).join('\n\n');

  const splitCheck = splitSegmentBodyIntoWindows(segments, 1_200);
  assert.ok(splitCheck.length >= 2, 'large segmentBody splits cleanly into multiple windows');

  const prompts = [];
  const registry = await buildBookRegistry({
    worldStore,
    worldId: 'w-big',
    segmentBody: segments,
    modelFingerprint: 'deepseek#DeepSeek-Flash',
    createdAt: '2026-12-24T00:00:00Z',
    contentHash: 'hash-big',
    maxSingleWindowTokens: 1_200,
    complete: async req => {
      prompts.push(req.user);
      if (prompts.length === 1) {
        return {
          text: JSON.stringify({
            entities: [
              { key: '罗兰', type: 'character', name: '罗兰', aliases: ['四王子'] },
              { key: '边陲镇', type: 'location', name: '边陲镇', aliases: [] },
            ],
          }),
        };
      }
      // Later window receives rolling memory from window 1!
      assert.ok(req.user.includes('罗兰:character'), 'rolling entity memory carried to later registry window');
      return {
        text: JSON.stringify({
          entities: [
            { key: '罗兰', type: 'character', name: '罗兰', aliases: ['罗兰·温布顿'] },
            { key: '安娜', type: 'character', name: '安娜', aliases: ['女巫'] },
          ],
        }),
      };
    },
  });

  assert.ok(prompts.length >= 2, `expected multi-step windowed calls, got ${prompts.length}`);
  assert.equal(registry.reused, false);
  assert.equal(registry.entities.length, 3);
  const roland = registry.entities.find(e => e.entityKey === '罗兰');
  assert.ok(roland.aliases.includes('四王子') && roland.aliases.includes('罗兰·温布顿'));
});
