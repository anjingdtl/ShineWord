import { currentAdventure, openAdventure } from '../../src/application/campaignPlan/compileAuthoredAdventure';
import { roles, type HarborRole } from '../../src/application/content/adventures/harbor';
import { getDatabaseRuntime } from './database';
import { createLocalSession, loadPlayRecovery } from './runtime';
import { loadScopedIntentDraft, saveScopedIntentDraft, clearScopedIntentDraft } from '../../src/application/campaign/playRecovery';

export { roles, currentAdventure };
export { ticketTitle, ticketSource } from '../../src/application/content/adventures/ticket';
export type { HarborRole };
export type Coordinates = { campaignId: string; branchId: string };
// Removing a shelf card never switches an existing saved game to online.
export const adventureFeatures = {
  newRuns: true,
  expression: true,
  novelPilot: false,
} as const;

export async function beginHarbor(role: HarborRole): Promise<Coordinates> {
  if (!adventureFeatures.newRuns) throw new Error('目前只可继续已有冒险。');
  const { db, worldStore } = await getDatabaseRuntime();
  const { campaignId, branchId } = await openAdventure({ db, worldStore, role,
    campaignId: `quay-${Date.now().toString(36)}`, createdAt: new Date().toISOString() });
  return { campaignId, branchId };
}

export async function lastAdventure() {
  const { db } = await getDatabaseRuntime();
  const row = await db.queryOne<{ campaign_id: string; branch_id: string; title: string; state_version: number }>(
    `SELECT c.campaign_id, b.branch_id, c.title, b.state_version FROM campaigns c JOIN branches b ON b.campaign_id=c.campaign_id
      LEFT JOIN turns t ON t.branch_id=b.branch_id AND t.committed_state_version=b.state_version
      WHERE c.status='active' ORDER BY max(b.created_at, coalesce(t.committed_at,b.created_at)) DESC,b.rowid DESC LIMIT 1`, []);
  if (!row) return null;
  const coords = { campaignId: row.campaign_id, branchId: row.branch_id };
  const session = await createLocalSession();
  const pending = await loadPlayRecovery(coords.campaignId, coords.branchId);
  const local = await session.isAuthoredBranch(coords.branchId);
  // One verified read gives the continue card what it needs to say where the
  // player stopped: who they are, what just happened and what is still open.
  const recoverLocked = !!pending && (pending.frozen || pending.unknownAttemptIds.length > 0);
  const view = local && !recoverLocked ? await session.readAuthoredAdventure(coords).catch(() => null) : null;
  return { coords, local, version: row.state_version, title: row.title,
    recover: recoverLocked,
    story: view?.story, previous: view?.previous ?? null };
}

export async function readAdventure(at: Coordinates) {
  return (await createLocalSession()).readAuthoredAdventure(at);
}

// A rewind copies the committed prefix verbatim. The first distinct turn
// belongs to the new route. No fork metadata is added to the save.
export async function forkPoints(at: Coordinates) {
  const {db}=await getDatabaseRuntime();
  const rows=await db.queryAll<{fork:number}>(`
    SELECT coalesce(max(p.committed_state_version),0) AS fork
    FROM branches b LEFT JOIN turns c ON c.branch_id=b.branch_id AND c.status='Committed'
    LEFT JOIN turns p ON p.branch_id=b.parent_branch_id AND p.turn_id=c.turn_id
      AND p.committed_state_version=c.committed_state_version AND p.status='Committed'
    WHERE b.campaign_id=? AND b.parent_branch_id=? GROUP BY b.branch_id`,[at.campaignId,at.branchId]);
  return rows.map(row=>row.fork);
}

/** Offline self-written draft isolated by campaign + branch + state version. */
export async function readHarborDraft(at: Coordinates, version: number): Promise<{ version: number; text: string } | null> {
  const { db } = await getDatabaseRuntime();
  const text = await loadScopedIntentDraft(db, at.campaignId, at.branchId, version);
  return text ? { version, text } : null;
}

export async function writeHarborDraft(at: Coordinates, version: number, text: string): Promise<void> {
  const { db } = await getDatabaseRuntime();
  await saveScopedIntentDraft(db, at.campaignId, at.branchId, version, text);
}

export async function clearHarborDraft(at: Coordinates): Promise<void> {
  const { db } = await getDatabaseRuntime();
  await clearScopedIntentDraft(db, at.campaignId, at.branchId);
}
