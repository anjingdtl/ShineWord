'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mkdtempDisposableSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { spawnSync } = require('node:child_process');
const { harbor, execute } = require('./helpers/harbor.cjs');
const { CampaignSession } = require('../dist/application/campaign/session');
const { loadPlayRecovery } = require('../dist/application/campaign/playRecovery');
const { AuthoredOutboxWake } = require('../dist/application/game/authoredOutboxWake');
const { SqliteLlmLedgerStore } = require('../dist/infra/sqlite/sqliteLlmLedgerStore');

const always = () => true;

test('a restarted local worker waits for an unattended branch lease, then drains exactly once', async t => {
  const { db, deps, start } = harbor();
  t.after(() => db.close());
  const at = await start('unattended', 'pilot', 'crossing-v1');
  const unknown = await start('review-by-owner', 'pilot', 'crossing-v1');
  const opened = await start('currently-open', 'pilot', 'crossing-v1');
  let wakes = 0;
  const local = new CampaignSession({ ...deps, wakeAuthoredOutbox: () => { wakes += 1; } });
  const first = await execute(local, at, 'pledge');
  await execute(local, at, 'inspect');
  await execute(local, unknown, 'pledge');
  assert.equal(wakes, 3, 'posting a turn should wake, not immediately claim');
  const count = sql => db.prepare(sql).get().n;
  assert.equal(count("SELECT COUNT(*) n FROM frozen_turn_postprocess_outbox WHERE status='running'"), 0);
  const epoch = Date.now();
  let now = epoch;
  const expired = epoch + 120_000;
  const retired = new CampaignSession(deps);
  retired.postProcessing.input.clock = () => new Date(now);
  retired.postProcessing.input.maxBatchHandoffs = 1;
  const dead = await retired.postProcessing.claimNextHandoffs(at.branchId, 'terminated-worker');
  assert.equal(dead.length, 1);
  assert.equal(dead[0].turnId, first.turnId);
  assert.equal(Date.parse(dead[0].leaseExpiresAt), expired);
  db.prepare('INSERT INTO story_memory_worker_leases (branch_id,lease_owner,fencing_token,lease_expires_at) VALUES (?,?,?,?)')
    .run(at.branchId, 'terminated-worker', 1, new Date(expired).toISOString());
  db.prepare("UPDATE frozen_turn_postprocess_outbox SET status='outcome_unknown' WHERE branch_id=?")
    .run(unknown.branchId);
  const fresh = new CampaignSession(deps);
  const concurrent = new CampaignSession(deps);
  fresh.postProcessing.input.clock = concurrent.postProcessing.input.clock = () => new Date(now);
  const rows = () => db.prepare('SELECT handoff_id, turn_id, status, attempts, episodic_indexed, physical_http_count FROM frozen_turn_postprocess_outbox WHERE branch_id=? ORDER BY committed_state_version').all(at.branchId);
  const state = await deps.turns.getState(at.branchId);
  const turns = count("SELECT COUNT(*) n FROM turns WHERE status='Committed'");
  const rolls = count('SELECT COUNT(*) n FROM roll_records');
  const indexed = [];
  const save = deps.episodic.store.saveTurnRecord.bind(deps.episodic.store);
  deps.episodic.store.saveTurnRecord = async record => { indexed.push(record.turnId); await save(record); };
  assert.equal((await fresh.readAuthoredAdventure(opened)).version, 0);
  now = expired - 1;
  assert.equal(await fresh.serviceAuthoredOutbox(always), expired);
  assert.deepEqual(rows().map(row => row.status), ['running', 'pending']);
  assert.deepEqual(indexed, []);
  now = expired;
  assert.equal(await fresh.serviceAuthoredOutbox(() => false), expired);
  assert.deepEqual(indexed, []);
  await Promise.all([fresh.serviceAuthoredOutbox(always), concurrent.serviceAuthoredOutbox(always)]);
  assert.equal(await fresh.serviceAuthoredOutbox(always), null);
  const end = rows();
  assert.deepEqual(end.map(row => [row.status,row.attempts,row.episodic_indexed,row.physical_http_count]),
    [['succeeded',2,1,0],['succeeded',1,1,0]]);
  assert.deepEqual(indexed, end.map(row => row.turn_id));
  assert.deepEqual(await deps.turns.getState(at.branchId), state);
  assert.equal(count("SELECT COUNT(*) n FROM turns WHERE status='Committed'"), turns);
  assert.equal(count('SELECT COUNT(*) n FROM roll_records'), rolls);
  assert.equal(count('SELECT COUNT(*) n FROM llm_request_attempts'), 0);
  assert.equal(db.prepare('SELECT status FROM frozen_turn_postprocess_outbox WHERE branch_id=?').get(unknown.branchId).status,
    'outcome_unknown');
  assert.deepEqual(db.prepare('PRAGMA quick_check').all().map(row => row.quick_check), ['ok']);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
});

test('killed after indexing: foreground wake finishes marked handoffs without re-indexing them', async () => {
  const dir = mkdtempDisposableSync(join(tmpdir(), 'shine-ticket-'));
  try {
    const file = join(dir.path, 'crash.sqlite');
    const child = spawnSync(process.execPath, [require.resolve('./helpers/crashTicket.cjs'),file,'indexed'],
      { timeout: 30_000, encoding: 'utf8' });
    assert.equal(child.status, 72, child.stderr);
    const { db, deps } = harbor(file, false);
    try {
      const waiting = db.prepare("SELECT COUNT(*) n FROM frozen_turn_postprocess_outbox WHERE status='running' AND episodic_indexed=1").get().n;
      assert.ok(waiting > 0);
      const session = new CampaignSession(deps);
      session.postProcessing.input.clock = () => new Date(Date.now() + 180_000);
      const save = deps.episodic.store.saveTurnRecord.bind(deps.episodic.store);
      const already = new Set(db.prepare("SELECT turn_id FROM frozen_turn_postprocess_outbox WHERE episodic_indexed=1").all().map(row => row.turn_id));
      deps.episodic.store.saveTurnRecord = async record => {
        assert.equal(already.has(record.turnId), false, 'durably indexed turn replayed');
        await save(record);
      };
      assert.equal(await session.serviceAuthoredOutbox(always), null);
      assert.equal(db.prepare("SELECT COUNT(*) n FROM frozen_turn_postprocess_outbox WHERE status='succeeded' AND episodic_indexed=1").get().n, 2);
      assert.equal(db.prepare('SELECT COUNT(*) n FROM roll_records').get().n, 1);
      assert.equal(db.prepare('SELECT COUNT(*) n FROM llm_request_attempts').get().n, 0);
    } finally { db.close(); }
  } finally { dir.remove(); }
});

test('foreground wake coalesces requests, does not start work while a result is pending, and resumes due work', async () => {
  let now = 1000;
  let id = 0;
  const timers = new Map();
  const calls = [];
  const future = now + 120_000;
  const clock = {
    now: () => now,
    set: (fn, delay) => { timers.set(++id, {fn, at:now + delay}); return id; },
    clear: key => timers.delete(key),
  };
  async function go(at) {
    now = at;
    for (const [key, timer] of [...timers]) if (timer.at <= at && timers.delete(key)) timer.fn();
    await new Promise(resolve => setImmediate(resolve));
  }
  const wake = new AuthoredOutboxWake(async canContinue => {
    assert.equal(canContinue(), true);
    calls.push(now);
    return calls.length === 1 ? future : null;
  }, clock);
  const result = wake.holdForeground();
  wake.setActive(true);
  wake.request();
  wake.request();
  await go(1050);
  assert.deepEqual(calls, []);
  assert.equal(timers.size, 0);
  result();
  result();
  await go(1229);
  assert.deepEqual(calls, []);
  await go(1230);
  assert.deepEqual(calls, [1230]);
  assert.equal([...timers.values()][0].at, future);
  wake.setActive(false);
  await go(future + 1);
  assert.deepEqual(calls, [1230]);
  wake.setActive(true);
  await go(future + 1);
  assert.deepEqual(calls, [1230, future + 1]);
  assert.equal(timers.size, 0, 'an empty queue should not poll');
});

test('one authenticated readback keeps the exact receipt and unknown-attempt veto with fewer DB calls', async t => {
  const { db, deps, start } = harbor();
  t.after(() => db.close());
  const at = await start('readback', 'pilot', 'crossing-v1');
  const session = new CampaignSession({ ...deps, wakeAuthoredOutbox: () => {} });
  await execute(session, at, 'pledge');
  const turn = await execute(session, at, 'inspect');
  const reads = [];
  for (const method of ['queryOne','queryAll']) {
    const original = deps.db[method].bind(deps.db);
    deps.db[method] = async (sql, params) => { reads.push(sql); return original(sql, params); };
  }
  const writes = [];
  const write = deps.db.execute.bind(deps.db);
  deps.db.execute = async (...args) => { writes.push(args[0]); return write(...args); };
  const before = await session.listDecision(at);
  assert.equal(await loadPlayRecovery(deps.db, at.campaignId, at.branchId), null);
  const oldScene = await session.explainTurn(at.campaignId, at.branchId, turn.turnId);
  const oldCalls = reads.length;
  reads.length = 0;
  const view = await session.readAuthoredAdventure(at);
  const { previous, resume, version, previews, ...decision } = view;
  assert.deepEqual(decision, before);
  // Row hints are derived from the same verified context: one preview per
  // visible step, no extra read and no write.
  assert.deepEqual(previews.map(preview => preview.step.candidateRef), view.steps.map(step => step.candidateRef));
  assert.deepEqual(previous, oldScene);
  assert.equal(previous.version, version);
  assert.ok(previous.dice);
  assert.equal(resume, null);
  assert.ok(reads.length <= oldCalls - 5, 'readback must not reload the same snapshot/plan/branch guards');
  assert.deepEqual(writes, []);
  t.diagnostic('deterministic SQLite adapter read calls: ' + oldCalls + ' → ' + reads.length + ' (not Android latency)');
  const ledger = new SqliteLlmLedgerStore(deps.db);
  const stale = await ledger.beginAttempt({logicalRequestId:'offline-proof', requestKind:'narrator',
    campaignId:at.campaignId, branchId:at.branchId,stateVersion:version,modelProfileFingerprint:'unit-test'}, 1);
  await ledger.updateAttempt(stale.attemptId,{status:'outcome_unknown'});
  await assert.rejects(session.readAuthoredAdventure(at),/存在待核对的联网请求/);
  await ledger.acknowledgePlayReplay({...at,expectedStateVersion:version,attemptIds:[stale.attemptId]});
  assert.deepEqual((await session.readAuthoredAdventure(at)).previous, oldScene);
});
