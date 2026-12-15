const { DatabaseSync } = require('node:sqlite');
const { BUILTIN_MIGRATIONS } = require('../../dist/infra/sqlite/builtinMigrations');
const { NodeSqliteAdapter, sha } = require('./mobileHarness.cjs');
const { SqliteWorldStore } = require('../../dist/infra/sqlite/sqliteWorldStore');
const { SqliteSourceStore } = require('../../dist/infra/sqlite/sqliteSourceStore');
const { SqliteTurnStore } = require('../../dist/infra/sqlite/sqliteTurnStore');
const { SqliteGameStore } = require('../../dist/infra/sqlite/sqliteGameStore');
const { SqliteNarrativeStore } = require('../../dist/infra/sqlite/sqliteNarrativeStore');
const { SqliteGuidanceStore } = require('../../dist/infra/sqlite/sqliteGuidanceStore');
const { SqliteCampaignPlanStore } = require('../../dist/infra/sqlite/sqliteCampaignPlanStore');
const { SqliteEpisodicStore } = require('../../dist/application/memory/episodicStore');
const { openAdventure } = require('../../dist/application/campaignPlan/compileAuthoredAdventure');

function harbor(file=':memory:', migrate=true) {
  const db = new DatabaseSync(file);
  if (migrate) for (const migration of BUILTIN_MIGRATIONS) db.exec(migration.sql);
  const adapter = new NodeSqliteAdapter(db);
  const worldStore = new SqliteWorldStore(adapter);
  const planStore = new SqliteCampaignPlanStore(adapter);
  const turns = new SqliteTurnStore(adapter);
  const sourceStore = new SqliteSourceStore(adapter);
  const game = new SqliteGameStore(adapter);
  const narratives = new SqliteNarrativeStore(adapter);
  const guidance = new SqliteGuidanceStore(adapter);
  const start = (campaignId='night', role='clerk', edition='lantern-v1') => openAdventure({
    campaignId, role, edition, db: adapter, worldStore, createdAt: '2026-12-15T01:00:00Z',
  });
  return { db, start, deps: { db: adapter, turns, worldStore, sourceStore, game, narratives, guidance, planStore, episodic: { store: new SqliteEpisodicStore(adapter) }, hashProvider: sha, random: { nextIntInclusive: () => 6 } } };
}

async function approve(session, at, methodId) {
  const { decisionPoint,steps } = await session.listDecision(at);
  const step=steps.find(s => s.methodId===methodId);
  if(!step) throw new Error(`${methodId} not in ${steps.map(s=>s.methodId).join(',')}`);
  const preview=await session.previewMove({...at,stateVersion:decisionPoint.stateVersion,candidateRef:step.candidateRef});
  if(preview.adjudication!=='fixed') throw new Error(`${methodId}: ${preview.adjudication}`);
  return { campaignId: at.campaignId,branchId: at.branchId,intent:step.firstStepIntent,guidanceChoice:preview.choice };
}
const execute = async (session,at,id) => session.playTurn(await approve(session,at,id));
module.exports = { harbor, approve, execute };
