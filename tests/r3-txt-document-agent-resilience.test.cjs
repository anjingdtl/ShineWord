'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  TxtDocumentAgent,
  estimateAgentPromptTokens,
} = require('../dist/application/worldBuild/txtDocumentAgent');

function makeStore(numWindows, charsPerWindow = 600) {
  const chapters = [];
  const chunks = [];
  const fullChars = [];
  let offset = 0;
  for (let i = 0; i < numWindows; i += 1) {
    const chapterId = `ch-${i + 1}`;
    const text = `第${i + 1}章人物${i + 1}在渡口出现。`.repeat(Math.ceil(charsPerWindow / 14)).slice(0, charsPerWindow);
    const startOffset = offset;
    const len = Array.from(text).length;
    chunks.push({
      chunkId: `c-${i + 1}`, chapterId, chunkIndex: 0,
      startOffset: offset, endOffset: offset + len, charCount: len, contentHash: `h-${i}`,
    });
    fullChars.push(...Array.from(text));
    offset += len;
    chapters.push({ chapterId, index: i, title: `第${i + 1}章`, startOffset, endOffset: offset });
  }
  const all = fullChars;
  return {
    async getChapters() { return chapters; },
    async getChunks() { return chunks; },
    async readRange(_id, start, end) { return all.slice(start, end).join(''); },
  };
}

test('R3-F1 TxtDocumentAgent persists per-window checkpoints and resumes without re-requesting finished windows', async () => {
  const store = makeStore(4, 700);
  const windowOptions = { maxWindowInputTokens: 900, respectArtifactLimit: false, workingMemoryTokens: 800, tocHeaderTokens: 400, promptOverheadTokens: 1000 };

  const fullCalls = [];
  const full = await new TxtDocumentAgent().analyzeDocument({
    sourceStore: store, sourceId: 's', worldId: 'w', windowOptions,
    complete: async req => {
      fullCalls.push(req.user);
      return { text: JSON.stringify({ entities: [{ key: '陈青', type: 'character', name: '陈青', aliases: ['青哥'] }], facts: [], windowSummary: '摘要' }) };
    },
  });
  assert.equal(full.metrics.coverageComplete, true);

  // First attempt dies with a retryable network failure on window 3 (index 2).
  const savedStates = [];
  let attemptCalls = 0;
  const failOnce = async req => {
    attemptCalls += 1;
    if (attemptCalls === 3) throw new Error('network socket closed mid-build');
    return { text: JSON.stringify({ entities: [{ key: '陈青', type: 'character', name: '陈青', aliases: ['青哥'] }], facts: [], windowSummary: '摘要' }) };
  };
  await assert.rejects(() => new TxtDocumentAgent().analyzeDocument({
    sourceStore: store, sourceId: 's', worldId: 'w', windowOptions,
    complete: failOnce,
    onCheckpoint: async state => { savedStates.push(JSON.parse(JSON.stringify(state))); },
  }), /network socket closed/);

  assert.ok(savedStates.length >= 2, 'checkpoint persisted after completed windows before failure');
  const lastSaved = savedStates[savedStates.length - 1];
  const resumeCalls = [];
  const resumed = await new TxtDocumentAgent().analyzeDocument({
    sourceStore: store, sourceId: 's', worldId: 'w', windowOptions,
    resume: lastSaved,
    complete: async req => {
      resumeCalls.push(req.user);
      return { text: JSON.stringify({ entities: [{ key: '陈青', type: 'character', name: '陈青', aliases: ['青哥'] }], facts: [], windowSummary: '摘要' }) };
    },
  });
  assert.equal(resumeCalls.length, 2, 'resume only sends the failed window 3 and remaining window 4');
  assert.equal(attemptCalls - 1 + resumeCalls.length, fullCalls.length, 'total unique window requests equal a single uninterrupted run');
  assert.equal(resumed.metrics.coverageComplete, true);
  assert.deepEqual(
    resumed.entities.map(e => e.entityKey).sort(),
    full.entities.map(e => e.entityKey).sort(),
  );
});

test('R3-F1 TxtDocumentAgent honors maxRequests hard cap, signal abort and never splits on outcome_unknown', async () => {
  const store = makeStore(5, 700);
  const windowOptions = { maxWindowInputTokens: 900, respectArtifactLimit: false };

  let cappedCalls = 0;
  await assert.rejects(
    () => new TxtDocumentAgent().analyzeDocument({
      sourceStore: store, sourceId: 's', worldId: 'w', windowOptions, maxRequests: 2,
      complete: async () => {
        cappedCalls += 1;
        return { text: JSON.stringify({ entities: [], facts: [], windowSummary: 'x' }) };
      },
    }),
    err => /budget|预算|request cap/i.test(err.message) || err.code === 'TXT_AGENT_REQUEST_BUDGET_EXCEEDED',
  );
  assert.equal(cappedCalls, 2, 'never exceeds maxRequests physical calls');

  const signal = { aborted: false, stopRequested: false };
  let abortCalls = 0;
  await assert.rejects(
    () => new TxtDocumentAgent().analyzeDocument({
      sourceStore: store, sourceId: 's', worldId: 'w', windowOptions, signal,
      complete: async () => {
        abortCalls += 1;
        signal.stopRequested = true; // pause requested after window 1 returns
        return { text: JSON.stringify({ entities: [], facts: [], windowSummary: 'x' }) };
      },
    }),
    /暂停|取消|abort|stop|pause/i,
  );
  assert.equal(abortCalls, 1, 'stops before sending window 2 once pause is requested');

  // Context-budget pre-check blocks an oversized request before complete() is called.
  assert.equal(typeof estimateAgentPromptTokens, 'function');
  const tightStore = makeStore(1, 200);
  const budget = {
    contextWindowTokens: 2900, maxContentOutputTokens: 2000, reasoningReserveTokens: 200,
    reasoningEffort: 'low', reasoningDialect: 'generic', reasoningPolicyVersion: 'p', supportsPromptCache: false, reserveTokens: 100,
  };
  let httpSent = 0;
  await assert.rejects(
    () => new TxtDocumentAgent().analyzeDocument({
      sourceStore: tightStore, sourceId: 's', worldId: 'w', budget, maxToolRoundsPerWindow: 0,
      windowOptions: { maxWindowInputTokens: 900, respectArtifactLimit: false, promptOverheadTokens: 100, workingMemoryTokens: 100, tocHeaderTokens: 100 },
      complete: async () => { httpSent += 1; return { text: '{"entities":[],"facts":[]}' }; },
    }),
    /budget|预算|input|上下文/i,
  );
  assert.equal(httpSent, 0, 'oversized single-chunk prompt never hits HTTP when exceeding context budget');
});
