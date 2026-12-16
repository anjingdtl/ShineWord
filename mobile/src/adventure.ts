import { currentAdventure, openAdventure } from '../../src/application/campaignPlan/compileAuthoredAdventure';
import { roles, type HarborRole } from '../../src/application/content/adventures/harbor';
import { getDatabaseRuntime } from './database';
import { createLocalSession, loadPlayRecovery } from './runtime';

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
  const view = local && !pending ? await session.readAuthoredAdventure(coords).catch(() => null) : null;
  return { coords, local, version: row.state_version, title: row.title,
    recover: !!pending && (pending.frozen || !!pending.unknownAttemptIds.length),
    story: view?.story, previous: view?.previous ?? null };
}

export async function readAdventure(at: Coordinates) {
  return (await createLocalSession()).readAuthoredAdventure(at);
}
