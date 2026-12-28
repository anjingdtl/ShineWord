'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const { BUILTIN_MIGRATIONS } = require('../dist/infra/sqlite/builtinMigrations');
const { SqliteSourceStore } = require('../dist/infra/sqlite/sqliteSourceStore');
const { SqliteBuildRunStore } = require('../dist/infra/sqlite/sqliteBuildRunStore');
const { SqliteWorldStore } = require('../dist/infra/sqlite/sqliteWorldStore');
const { importTxtSourceStreaming } = require('../dist/application/import/streamingTxtImport');
const { createExtractionRun, executeRun } = require('../dist/application/worldBuild/coordinator');
const { TXT_DOCUMENT_AGENT_VERSION } = require('../dist/application/worldBuild/txtDocumentAgent');

class NodeSqliteAdapter {
  constructor(db) { this.db = db; this.chain = Promise.resolve(); }
  async execute(sql, params = []) {
    if (params.length === 0 && sql.includes(';')) { this.db.exec(sql); return 0; }
    return this.db.prepare(sql).run(...params).changes;
  }
  async queryOne(sql, params = []) { return this.db.prepare(sql).get(...params) ?? null; }
  async queryAll(sql, params = []) { return this.db.prepare(sql).all(...params); }
  transaction(work) {
    const run = () => {
      this.db.exec('BEGIN IMMEDIATE');
      return work(this).then(
        value => { this.db.exec('COMMIT'); return value; },
        error => { this.db.exec('ROLLBACK'); throw error; },
      );
    };
    const next = this.chain.then(run, run);
    this.chain = next.then(() => undefined, () => undefined);
    return next;
  }
}

const sha = {
  async sha256BytesHex(bytes) { return crypto.createHash('sha256').update(bytes).digest('hex'); },
  async sha256Hex(input) { return crypto.createHash('sha256').update(input, 'utf8').digest('hex'); },
};

function setupDb() {
  const db = new DatabaseSync(':memory:');
  for (const migration of BUILTIN_MIGRATIONS) db.exec(migration.sql);
  return db;
}

const BUDGET = {
  contextWindowTokens: 128_000,
  maxContentOutputTokens: 8_192,
  reasoningReserveTokens: 1_024,
  reasoningEffort: 'low',
  reasoningTier: 'low',
  reasoningDialect: 'generic',
  reasoningPolicyVersion: 'policy-1',
  supportsPromptCache: false,
  reserveTokens: 2_000,
};

async function prepareSyntheticTxt(db, chapterCount = 8) {
  const adapter = new NodeSqliteAdapter(db);
  const store = new SqliteSourceStore(adapter);
  const parts = [];
  for (let i = 0; i < chapterCount; i += 1) {
    parts.push(`第${i + 1}章 渡口卷${i + 1}\n北渡的陈青与南渡的周白在第${i + 1}章渡口相遇。陈青被称为掌柜，周白也被称为掌柜。${'渡口风声与灯影摇曳，两人隔河而望互不相让。'.repeat(18)}`);
  }
  const text = parts.join('\n\n') + '\n\n第九章 后段禁区\n绝密后段暗号XYZ只出现在第九章深处。' + '后段风浪。'.repeat(200);
  const buffer = Buffer.from(text, 'utf8');
  const rawSha256Hex = crypto.createHash('sha256').update(buffer).digest('hex');
  const sourceId = 'src-r3-agent';
  const decoder = new TextDecoder('utf-8');
  const source = {
    encoding: 'utf-8', rawSha256Hex,
    get byteLength() { return buffer.length; },
    async readText(offset, maxBytes) {
      const end = Math.min(offset + maxBytes, buffer.length);
      const atEof = end >= buffer.length;
      const text = decoder.decode(buffer.subarray(offset, end), { stream: !atEof });
      return { text, nextByteOffset: end, atEof };
    },
  };
  const now = '2026-12-24T00:00:00.000Z';
  await store.beginStaging({
    sourceId, rawSha256Hex, normalizedTreeHash: '',
    normalizeTreeHashVersion: 'normalize-hash-shard-tree-1', byteLength: buffer.length,
    codePointCount: 0, encoding: 'utf-8', normalizeVersion: 'normalize-1',
    chapterSplitVersion: 'chapter-split-1', normalizeShardScheme: 'normalize-shard-1',
    splitStrategy: 'standard', fileName: 'r3-synthetic.txt', title: '合成渡口',
    status: 'staging', createdAt: now, updatedAt: now,
  });
  const result = await importTxtSourceStreaming(source, store, sourceId, {
    sha256Hex: sha.sha256Hex, sha256BytesHex: sha.sha256BytesHex,
  });
  await store.activateSource({
    manifest: {
      sourceId, rawSha256Hex: result.rawSha256Hex, normalizedTreeHash: result.normalizedTreeHash,
      normalizeTreeHashVersion: 'normalize-hash-shard-tree-1', byteLength: result.byteLength,
      codePointCount: result.codePointCount, encoding: result.encoding,
      normalizeVersion: result.normalizeVersion, chapterSplitVersion: result.chapterSplitVersion,
      normalizeShardScheme: result.normalizeShardScheme, splitStrategy: result.splitStrategy,
      fileName: 'r3-synthetic.txt', title: '合成渡口', status: 'active', createdAt: now, updatedAt: now,
    },
    chapters: result.chapters,
    chunks: result.chunks,
  });
  return { sourceStore: store, result, text };
}

function agentWindowReply(req) {
  const user = req.user;
  return {
    text: JSON.stringify({
      entities: [
        { key: '陈青', type: 'character', name: '陈青', aliases: ['掌柜'] },
        { key: '周白', type: 'character', name: '周白', aliases: ['掌柜'] },
      ],
      facts: user.includes('北渡的陈青') ? [{
        subject: '陈青', predicate: 'alias_of', value: { alias: '掌柜' },
        segment: 1, quote: '陈青被称为掌柜',
      }] : [],
      windowSummary: '陈青与周白两位掌柜隔河相望。',
    }),
  };
}

const emptyGroup = { version: 'mock-group-1', extract: async () => ({ entities: [], facts: [], events: [], ruleMappings: [], rejectedQuotes: 0 }) };

test('R3-F2 production executeRun runs TxtDocumentAgent, persists seeds/hints/closure and reuses checkpoint on resume', async () => {
  const db = setupDb();
  try {
    const { sourceStore, result } = await prepareSyntheticTxt(db, 8);
    const adapter = new NodeSqliteAdapter(db);
    const runStore = new SqliteBuildRunStore(adapter);
    const worldStore = new SqliteWorldStore(adapter);
    const worldId = 'w-r3-agent';
    const runId = 'run-r3-agent';
    await createExtractionRun(
      { sourceStore, runStore, worldStore, sha256Hex: sha.sha256Hex },
      { runId, worldId, sourceId: 'src-r3-agent', modelFingerprint: 'mock#m', title: 't', extractorVersion: 'mock-1', mode: 'group', budget: BUDGET },
    );

    const agentPrompts = [];
    let pauseOnFirstGroup = true;
    const signal = { aborted: false, stopRequested: false };
    const agentComplete = async req => {
      agentPrompts.push(req.user);
      return agentWindowReply(req);
    };
    const groupInputs = [];
    const groupExtractor = {
      version: 'mock-group-1',
      extract: async input => {
        groupInputs.push(input);
        if (pauseOnFirstGroup) { pauseOnFirstGroup = false; signal.aborted = true; }
        return { entities: [], facts: [], events: [], ruleMappings: [], rejectedQuotes: 0 };
      },
    };
    const agentOpts = {
      complete: agentComplete,
      windowOptions: { maxWindowInputTokens: 1_200, respectArtifactLimit: false },
      maxRequests: 40,
    };
    const first = await executeRun({
      sourceStore, runStore, worldStore, extractor: emptyGroup, groupExtractor,
      sha256Hex: sha.sha256Hex, signal, documentAgent: agentOpts, concurrency: 1,
    }, runId);
    assert.equal(first.completed, false);
    const callsAfterAgent = agentPrompts.length;
    assert.ok(callsAfterAgent >= 2, `agent ran multiple reading windows (${callsAfterAgent})`);

    // Window-level or completed-pass checkpoint persisted in world_jobs.
    const agentJob = await worldStore.getJob(worldId, `job-txt-agent-${runId}`);
    assert.ok(agentJob, 'agent checkpoint job persisted in worldStore');
    assert.equal(agentJob.status, 'done');
    assert.ok(agentJob.extractorVersion.startsWith(TXT_DOCUMENT_AGENT_VERSION));

    // Resume run (same runId) -> agent pass must be served from checkpoint with 0 new agent LLM calls.
    signal.aborted = false;
    const second = await executeRun({
      sourceStore, runStore, worldStore, extractor: emptyGroup, groupExtractor,
      sha256Hex: sha.sha256Hex, signal, documentAgent: agentOpts, concurrency: 1,
    }, runId);
    assert.equal(second.completed, true, 'run completed after resume');
    assert.equal(agentPrompts.length, callsAfterAgent, 'completed agent pass reused with 0 additional LLM calls');

    // Both 掌柜 characters persisted as distinct global entity seeds.
    const entities = await worldStore.listEntities(worldId);
    const chen = entities.find(e => e.name === '陈青');
    const zhou = entities.find(e => e.name === '周白');
    assert.ok(chen && zhou, 'both 陈青 and 周白 persisted as entity seeds');
    assert.notEqual(chen.entityId, zhou.entityId);

    // Extraction requests received cross-window agent glossary / memory hints.
    const hintsSeen = groupInputs.map(g => `${g.focusSummary ?? ''}\n${g.agentMemorySummary ?? ''}`).join('\n');
    assert.ok(hintsSeen.includes('陈青'), 'agent entity glossary injected into extraction requests');

    // Final closure verification record persisted and complete.
    const verifyJob = await worldStore.getJob(worldId, `job-txt-agent-verify-${runId}`);
    assert.ok(verifyJob && verifyJob.status === 'done', 'final agent closure verification persisted');
    const verdict = JSON.parse(verifyJob.resultJson);
    assert.equal(verdict.coverageComplete, true);
    assert.equal(verdict.extractionCoverageComplete, true);
    assert.deepEqual(verdict.uncoveredChunkIds, []);
  } finally {
    db.close();
  }
});

test('R3-F2 agent mid-pass transient failure resumes from window checkpoint with zero duplicate window calls', async () => {
  const db = setupDb();
  try {
    const { sourceStore } = await prepareSyntheticTxt(db, 8);
    const adapter = new NodeSqliteAdapter(db);
    const runStore = new SqliteBuildRunStore(adapter);
    const worldStore = new SqliteWorldStore(adapter);
    const worldId = 'w-r3-resume';
    const runId = 'run-r3-resume';
    await createExtractionRun(
      { sourceStore, runStore, worldStore, sha256Hex: sha.sha256Hex },
      { runId, worldId, sourceId: 'src-r3-agent', modelFingerprint: 'mock#m', title: 't', extractorVersion: 'mock-1', mode: 'group', budget: BUDGET },
    );

    const seenWindowIds = [];
    let failAt = 3;
    let attempts = 0;
    const complete = async req => {
      attempts += 1;
      const match = req.user.match(/【当前阅读窗口 (win-[0-9a-z-]+)/);
      const wid = match ? match[1] : 'reconcile';
      if (attempts === failAt) throw new Error('network socket closed mid-agent-pass');
      seenWindowIds.push(wid);
      return agentWindowReply(req);
    };
    const opts = {
      complete,
      windowOptions: { maxWindowInputTokens: 1_200, respectArtifactLimit: false },
      maxRequests: 30,
    };
    const first = await executeRun({
      sourceStore, runStore, worldStore, extractor: emptyGroup, groupExtractor: emptyGroup,
      sha256Hex: sha.sha256Hex, documentAgent: opts, concurrency: 1,
    }, runId);
    assert.equal(first.completed, false);
    const failedRun = await runStore.getRun(runId);
    assert.equal(failedRun.status, 'failed_retryable');
    assert.equal(seenWindowIds.length, 2, 'two windows completed before 3rd window network failure');

    const second = await executeRun({
      sourceStore, runStore, worldStore, extractor: emptyGroup, groupExtractor: emptyGroup,
      sha256Hex: sha.sha256Hex, documentAgent: opts, concurrency: 1,
    }, runId);
    assert.equal(second.completed, true, 'resumed run completed');
    assert.equal(new Set(seenWindowIds).size, seenWindowIds.length, 'no completed window ID was ever re-requested');
    assert.ok(seenWindowIds.length >= 3);
  } finally {
    db.close();
  }
});

test('R3-F2 agent outcome_unknown parks run in needs_review and never auto-replays', async () => {
  const db = setupDb();
  try {
    const { sourceStore } = await prepareSyntheticTxt(db, 8);
    const adapter = new NodeSqliteAdapter(db);
    const runStore = new SqliteBuildRunStore(adapter);
    const worldStore = new SqliteWorldStore(adapter);
    const worldId = 'w-r3-unk';
    const runId = 'run-r3-unk';
    await createExtractionRun(
      { sourceStore, runStore, worldStore, sha256Hex: sha.sha256Hex },
      { runId, worldId, sourceId: 'src-r3-agent', modelFingerprint: 'mock#m', title: 't', extractorVersion: 'mock-1', mode: 'group', budget: BUDGET },
    );
    let agentCalls = 0;
    let groupCalls = 0;
    const deps = {
      sourceStore, runStore, worldStore, extractor: emptyGroup,
      groupExtractor: { version: 'g', extract: async () => { groupCalls += 1; return emptyGroup.extract(); } },
      sha256Hex: sha.sha256Hex, concurrency: 1,
      documentAgent: {
        complete: async () => { agentCalls += 1; throw new Error('outcome_unknown: connection lost after dispatch'); },
        windowOptions: { maxWindowInputTokens: 1_200, respectArtifactLimit: false },
      },
    };
    const first = await executeRun(deps, runId);
    assert.equal(first.completed, false);
    assert.equal(agentCalls, 1);
    assert.equal(groupCalls, 0, 'extraction not started over unknown pre-pass billing');
    const row = await runStore.getRun(runId);
    assert.equal(row.status, 'needs_review');
    assert.equal(row.lastErrorCode, 'outcome_unknown');

    const second = await executeRun(deps, runId);
    assert.equal(second.completed, false);
    assert.equal(agentCalls, 1, 'automatic resume never replays outcome_unknown agent request');
  } finally {
    db.close();
  }
});

test('R3-F2 agent respects run scope (never sends un-authorized later text) and maxRequests hard cap', async () => {
  const db = setupDb();
  try {
    const { sourceStore, result, text } = await prepareSyntheticTxt(db, 8);
    const adapter = new NodeSqliteAdapter(db);
    const runStore = new SqliteBuildRunStore(adapter);
    const worldStore = new SqliteWorldStore(adapter);
    const scopeEnd = Array.from(text.split('第九章 后段禁区')[0]).length;
    const worldId = 'w-r3-scope';
    const runId = 'run-r3-scope';
    await createExtractionRun(
      { sourceStore, runStore, worldStore, sha256Hex: sha.sha256Hex },
      { runId, worldId, sourceId: 'src-r3-agent', modelFingerprint: 'mock#m', title: 't', extractorVersion: 'mock-1', mode: 'group', budget: BUDGET,
        scope: { startCp: 0, endCp: scopeEnd } },
    );
    const prompts = [];
    const done = await executeRun({
      sourceStore, runStore, worldStore, extractor: emptyGroup, groupExtractor: emptyGroup,
      sha256Hex: sha.sha256Hex, concurrency: 1,
      documentAgent: {
        complete: async req => { prompts.push(req.user); return agentWindowReply(req); },
        windowOptions: { maxWindowInputTokens: 1_200, respectArtifactLimit: false },
      },
    }, runId);
    assert.equal(done.completed, true);
    assert.ok(prompts.length >= 2);
    assert.ok(prompts.every(p => !p.includes('绝密后段暗号XYZ')), 'agent never received text outside run scope');

    // maxRequests cap: tiny cap never sends more than cap calls, leaves partial canon untouched.
    const runId2 = 'run-r3-cap';
    await createExtractionRun(
      { sourceStore, runStore, worldStore, sha256Hex: sha.sha256Hex },
      { runId: runId2, worldId: 'w-r3-cap', sourceId: 'src-r3-agent', modelFingerprint: 'mock#m', title: 't', extractorVersion: 'mock-1', mode: 'group', budget: BUDGET },
    );
    let capCalls = 0;
    const capped = await executeRun({
      sourceStore, runStore, worldStore, extractor: emptyGroup, groupExtractor: emptyGroup,
      sha256Hex: sha.sha256Hex, concurrency: 1,
      documentAgent: {
        maxRequests: 2,
        complete: async req => { capCalls += 1; return agentWindowReply(req); },
        windowOptions: { maxWindowInputTokens: 1_200, respectArtifactLimit: false },
      },
    }, runId2);
    assert.equal(capCalls, 2, 'hard maxRequests cap respected exactly');
    assert.equal(capped.completed, false, 'incomplete agent pass under hard cap stops honestly as retryable');
    const capEntities = (await worldStore.listEntities('w-r3-cap')).filter(e => e.name === '周白');
    assert.equal(capEntities.length, 0, 'no partial global seeds committed from an unfinished agent pass');
  } finally {
    db.close();
  }
});
