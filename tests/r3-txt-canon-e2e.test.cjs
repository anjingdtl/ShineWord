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
const { LlmGroupExtractor } = require('../dist/application/world/llmGroupExtractor');

class Adapter {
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
const sha = {
  async sha256BytesHex(b) { return crypto.createHash('sha256').update(b).digest('hex'); },
  async sha256Hex(s) { return crypto.createHash('sha256').update(s, 'utf8').digest('hex'); },
};

test('R3-F4 end-to-end TXT build with real LlmGroupExtractor + Mock Provider persists canon facts and verifies spans', async () => {
  const db = new DatabaseSync(':memory:');
  for (const m of BUILTIN_MIGRATIONS) db.exec(m.sql);
  const adapter = new Adapter(db);
  const sourceStore = new SqliteSourceStore(adapter);
  const runStore = new SqliteBuildRunStore(adapter);
  const worldStore = new SqliteWorldStore(adapter);

  const marker = '北渡陈青被称为掌柜，南渡周白也被称为掌柜。';
  const text = '第一章 北渡\n' + (marker + '夜雨打在渡口青石板上，船灯摇晃。').repeat(40)
    + '\n\n第二章 南渡\n' + (marker + '江风穿过长街，两名掌柜各自清点账目。').repeat(40);
  const buffer = Buffer.from(text, 'utf8');
  const decoder = new TextDecoder('utf-8');
  const rawSha = crypto.createHash('sha256').update(buffer).digest('hex');
  const sourceId = 'src-canon-e2e';
  const source = {
    encoding: 'utf-8', rawSha256Hex: rawSha,
    get byteLength() { return buffer.length; },
    async readText(offset, maxBytes) {
      const end = Math.min(offset + maxBytes, buffer.length);
      return { text: decoder.decode(buffer.subarray(offset, end), { stream: end < buffer.length }), nextByteOffset: end, atEof: end >= buffer.length };
    },
  };
  const now = '2026-12-28T00:00:00.000Z';
  await sourceStore.beginStaging({
    sourceId, rawSha256Hex: rawSha, normalizedTreeHash: '', normalizeTreeHashVersion: 'normalize-hash-shard-tree-1',
    byteLength: buffer.length, codePointCount: 0, encoding: 'utf-8', normalizeVersion: 'normalize-1',
    chapterSplitVersion: 'chapter-split-1', normalizeShardScheme: 'normalize-shard-1', splitStrategy: 'standard',
    fileName: 'canon-e2e.txt', title: '合成双掌柜', status: 'staging', createdAt: now, updatedAt: now,
  });
  const result = await importTxtSourceStreaming(source, sourceStore, sourceId, {
    sha256Hex: sha.sha256Hex, sha256BytesHex: sha.sha256BytesHex,
  });
  await sourceStore.activateSource({
    manifest: {
      sourceId, rawSha256Hex: result.rawSha256Hex, normalizedTreeHash: result.normalizedTreeHash,
      normalizeTreeHashVersion: 'normalize-hash-shard-tree-1', byteLength: result.byteLength,
      codePointCount: result.codePointCount, encoding: result.encoding, normalizeVersion: result.normalizeVersion,
      chapterSplitVersion: result.chapterSplitVersion, normalizeShardScheme: result.normalizeShardScheme,
      splitStrategy: result.splitStrategy, fileName: 'canon-e2e.txt', title: '合成双掌柜', status: 'active', createdAt: now, updatedAt: now,
    },
    chapters: result.chapters, chunks: result.chunks,
  });

  const budget = {
    contextWindowTokens: 32_768, maxContentOutputTokens: 4_096, reasoningReserveTokens: 512,
    reasoningEffort: 'low', reasoningTier: 'low', reasoningDialect: 'generic', reasoningPolicyVersion: 'p',
    supportsPromptCache: false, reserveTokens: 1_000,
  };
  const worldId = 'w-canon-e2e';
  const runId = 'run-canon-e2e';
  await createExtractionRun(
    { sourceStore, runStore, worldStore, sha256Hex: sha.sha256Hex },
    { runId, worldId, sourceId, modelFingerprint: 'mock#local', title: '合成双掌柜', extractorVersion: 'mock-v1', mode: 'group', budget },
  );

  let llmCalls = 0;
  const mockComplete = async request => {
    llmCalls += 1;
    const user = request.user;
    const s1Idx = user.indexOf('[S1 ');
    const s2Idx = user.indexOf('\n\n[S2 ', s1Idx + 4);
    const seg1Text = (s1Idx >= 0 ? user.slice(user.indexOf('\n', s1Idx) + 1, s2Idx >= 0 ? s2Idx : undefined) : user);
    const pos = seg1Text.indexOf(marker);
    assert.ok(pos >= 0, 'segment 1 prompt contains marker sentence');
    const quote = seg1Text.slice(pos, pos + marker.length);
    return {
      text: JSON.stringify({
        entities: [
          { key: '陈青', type: 'character', name: '陈青', aliases: ['掌柜'] },
          { key: '周白', type: 'character', name: '周白', aliases: ['掌柜'] },
        ],
        facts: [
          { subject: '陈青', predicate: 'named', value: { name: '陈青' }, status: 'explicit', confidence: 1, segment: 1, quote },
          { subject: '周白', predicate: 'named', value: { name: '周白' }, status: 'explicit', confidence: 1, segment: 1, quote },
        ],
        events: [], ruleMappings: [],
      }),
    };
  };
  const groupExtractor = new LlmGroupExtractor(mockComplete, 4_096, 'low');

  const runResult = await executeRun({
    sourceStore, runStore, worldStore,
    extractor: { version: 'unused', extract: async () => ({ entities: [], facts: [], events: [], ruleMappings: [], rejectedQuotes: 0 }) },
    groupExtractor,
    sha256Hex: sha.sha256Hex,
    concurrency: 1,
    budget,
    documentAgentVerify: {
      factSpans: async () => db.prepare('SELECT start_offset AS startOffset, end_offset AS endOffset, quote FROM fact_sources WHERE world_id = ? LIMIT 100').all(worldId),
    },
  }, runId);

  assert.equal(runResult.completed, true, 'real group extraction run completed');
  assert.ok(llmCalls >= 1, `LLM mock called ${llmCalls} times`);
  const facts = await worldStore.listFacts(worldId);
  assert.ok(facts.length >= 2, `persisted canon facts ${facts.length} >= 2`);
  const spans = db.prepare('SELECT start_offset, end_offset, quote FROM fact_sources WHERE world_id = ?').all(worldId);
  assert.ok(spans.length >= 2, 'fact_sources spans persisted');

  const entities = await worldStore.listEntities(worldId);
  assert.ok(entities.some(e => e.name === '陈青') && entities.some(e => e.name === '周白'), 'both 掌柜 characters persisted separately in canon');

  const verifyJob = await worldStore.getJob(worldId, `job-txt-agent-verify-${runId}`);
  assert.ok(verifyJob && verifyJob.status === 'done', 'agent closure verification job persisted');
  const verdict = JSON.parse(verifyJob.resultJson);
  assert.equal(verdict.coverageComplete, true);
  assert.equal(verdict.extractionCoverageComplete, true);
  assert.ok(verdict.verifiedFactSpans >= 2, `verbatim spans verified against local shards: ${verdict.verifiedFactSpans}`);
  assert.equal(verdict.rejectedFactSpans, 0, 'no verified span failed local shard check');
  db.close();
});
