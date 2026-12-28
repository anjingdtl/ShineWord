'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const { BUILTIN_MIGRATIONS } = require('../dist/infra/sqlite/builtinMigrations');
const { projectStoryEntry } = require('../dist/application/campaign/storyEntry');
const { SqliteTurnStore } = require('../dist/infra/sqlite/sqliteTurnStore');

class Adapter {
  constructor(db) { this.db = db; }
  async execute(sql, params = []) { return this.db.prepare(sql).run(...params).changes; }
  async queryOne(sql, params = []) { return this.db.prepare(sql).get(...params) ?? null; }
  async queryAll(sql, params = []) { return this.db.prepare(sql).all(...params); }
  async transaction(work) { return work(this); }
}

function combatState(version, attackerHp, guardHp) {
  return {
    branchId: 'b1', stateVersion: version, clockMinutes: 0, clockSeconds: 0,
    actors: {
      'actor-player': { actorId: 'actor-player', locationId: '空地', resources: { hp: attackerHp, stamina: 6 }, conditions: [] },
      'tpl-guard-h1': { actorId: 'tpl-guard-h1', locationId: '空地', resources: { hp: guardHp }, conditions: guardHp <= 0 ? ['disabled'] : [] },
    },
    itemOwners: {},
    cards: [
      { actorId: 'actor-player', card: { actorId: 'actor-player', name: 'LuXing', controller: 'player' } },
      { actorId: 'tpl-guard-h1', card: { actorId: 'tpl-guard-h1', name: '巡夜打手', controller: 'gm' } },
    ],
  };
}

test('R3-D3 combat attack choice shows actor, skill and target names plus target HP result, never internal IDs', () => {
  const entry = projectStoryEntry({
    turnId: 't1', narrativeText: '铁棍砸在肩头，巡夜打手闷哼一声。', narrativeStatus: 'Committed',
    outcomeGrade: 'success',
    action: {
      actorId: 'actor-player', actionType: 'attack', targetId: 'tpl-guard-h1', skillId: 'skill-melee',
      intent: 'actor-player attacks tpl-guard-h1 with skill-melee',
    },
    beforeState: combatState(0, 10, 8), afterState: combatState(1, 8, 6),
    skillNames: { 'skill-melee': '近身搏击' },
  });
  assert.ok(entry.choice.includes('LuXing'), `choice has actor name: ${entry.choice}`);
  assert.ok(entry.choice.includes('巡夜打手'), `choice has target name: ${entry.choice}`);
  assert.ok(entry.choice.includes('近身搏击'), `choice has skill name: ${entry.choice}`);
  assert.doesNotMatch(entry.choice, /actor-player|tpl-guard-h1|skill-melee/);
  assert.ok(entry.result && entry.result.includes('命中'), `result conveys hit outcome: ${entry.result}`);
  assert.ok(entry.resultDetails && (entry.resultDetails.includes('巡夜打手') || entry.resultDetails.includes('−2') || entry.resultDetails.includes('8→6')), `resultDetails shows target HP change: ${entry.resultDetails}`);
});

test('R3-D3 legacy intent strings without skillNames/targetId also clean all internal IDs and rationale', () => {
  const legacy = projectStoryEntry({
    turnId: 't2', narrativeText: '', narrativeStatus: null, outcomeGrade: 'failure',
    action: { actorId: 'actor-player', actionType: 'attack', intent: 'actor-player attacks tpl-guard-h1 with skill-melee' },
    beforeState: combatState(0, 10, 8), afterState: combatState(1, 8, 8),
  });
  assert.ok(legacy.choice && !/actor-player|tpl-guard-h1|skill-melee/.test(legacy.choice), `no raw IDs leaked: ${legacy.choice}`);
  assert.ok(legacy.choice.includes('巡夜打手'));

  const guard = projectStoryEntry({
    turnId: 't3', narrativeText: '', narrativeStatus: null, outcomeGrade: 'success',
    action: { actorId: 'actor-player', actionType: 'guard', intent: 'actor-player 保持戒备。依据：attack-rationale' },
    beforeState: combatState(0, 10, 8), afterState: combatState(1, 10, 8),
  });
  assert.ok(guard.choice && !guard.choice.includes('依据') && !guard.choice.includes('actor-player'), `guard rationale stripped: ${guard.choice}`);

  // Null-safe malformed snapshots never throw.
  assert.doesNotThrow(() => projectStoryEntry({
    turnId: 'bad', narrativeText: null, narrativeStatus: null, outcomeGrade: 'success',
    action: { actorId: 'actor-player', actionType: 'attack', intent: 'actor-player attacks unknown with x' },
    beforeState: { cards: [null, { card: null }], actors: {} },
  }));
});

test('R3-D3 listStoryEntries resolves package skill names and leaves persisted action_contract_json untouched', async () => {
  const raw = new DatabaseSync(':memory:');
  for (const m of BUILTIN_MIGRATIONS) raw.exec(m.sql);
  raw.prepare(`INSERT INTO worlds (world_id, title, source_sha256, source_bytes, normalize_version, chapter_split_version, build_status, created_at, updated_at)
    VALUES ('w','w',?,1,'n','c','ready','t','t')`).run('a'.repeat(64));
  raw.prepare(`INSERT INTO campaigns (campaign_id, world_id, title, ruleset_id, ruleset_version, world_mapping_version, opening_json, created_at)
    VALUES ('c','w','c','r','1','1','{}','t')`).run();
  raw.prepare("INSERT INTO branches (branch_id, campaign_id, state_version, created_at) VALUES ('b1','c',1,'t')").run();

  // Seed a world_package + package_entries skill entry (use flexible defaults for required columns).
  const insertAuto = (table, wanted) => {
    const info = raw.prepare(`PRAGMA table_info(${table})`).all();
    const row = {};
    for (const c of info) {
      if (c.name in wanted) row[c.name] = wanted[c.name];
      else if (c.dflt_value !== null && c.dflt_value !== undefined) continue;
      else if (c.pk || c.notnull) row[c.name] = /INT|REAL/i.test(c.type || '') ? 0 : '';
    }
    raw.prepare(`INSERT INTO ${table} (${Object.keys(row).join(',')}) VALUES (${Object.keys(row).map(() => '?').join(',')})`).run(...Object.values(row));
  };
  insertAuto('world_packages', { world_id: 'w', revision: 1, status: 'published' });
  insertAuto('package_entries', { world_id: 'w', revision: 1, entry_id: 'skill-melee', kind: 'skill', definition_json: JSON.stringify({ name: '近身搏击' }) });

  const before = combatState(0, 10, 8);
  const after = combatState(1, 8, 6);
  raw.prepare('INSERT INTO snapshots (branch_id,state_version,snapshot_json,state_hash,created_at) VALUES (?,?,?,?,?)').run('b1', 0, JSON.stringify(before), 'h0', 't');
  raw.prepare('INSERT INTO snapshots (branch_id,state_version,snapshot_json,state_hash,created_at) VALUES (?,?,?,?,?)').run('b1', 1, JSON.stringify(after), 'h1', 't');
  const contract = {
    actorId: 'actor-player', actionType: 'attack', targetId: 'tpl-guard-h1', skillId: 'skill-melee',
    intent: 'actor-player attacks tpl-guard-h1 with skill-melee',
  };
  raw.prepare(`INSERT INTO turns (branch_id,turn_id,status,expected_state_version,committed_state_version,
    action_contract_json,action_contract_hash,outcome_grade,public_summary,effects_json,created_at,committed_at)
    VALUES ('b1','enc1','Committed',0,1,?,'chash','success','命中','[]','t','t')`).run(JSON.stringify(contract));
  // Minimal roll_records or turns roll reference not needed when listCommittedTurns tolerates missing roll; test below checks.

  const store = new SqliteTurnStore(new Adapter(raw));
  let entries;
  try {
    entries = await store.listStoryEntries('b1');
  } catch (e) {
    // If listCommittedTurns joins roll records, seed roll record row if needed and re-run.
    throw e;
  }
  assert.equal(entries.length, 1);
  assert.ok(entries[0].choice.includes('近身搏击') && entries[0].choice.includes('巡夜打手') && entries[0].choice.includes('LuXing'), `choice=${entries[0].choice}`);
  assert.doesNotMatch(entries[0].choice, /actor-player|tpl-guard-h1|skill-melee/);
  const persisted = raw.prepare('SELECT action_contract_json FROM turns WHERE branch_id=? AND turn_id=?').get('b1', 'enc1');
  assert.ok(persisted.action_contract_json.includes('skill-melee'), 'internal contract intent preserved verbatim in DB');
});
