import type { CampaignContentArtifactV1, CampaignIntentV1, CampaignPlanV1 } from '../../domain/campaignPlan/types';
import { validateCampaignIntent, validateCampaignPlan, validateOrdinarySuccessCompletion } from '../../domain/campaignPlan/planValidation';
import { validateEndingCompletionOrder } from '../../domain/campaignPlan/endingValidation';
import { validateCampaignPlanCausality } from '../../domain/campaignPlan/causalityValidation';
import { utf8Bytes } from '../../domain/world/textOffsets';
import { SqliteCampaignPlanStore } from '../../infra/sqlite/sqliteCampaignPlanStore';
import type { SqliteWorldStore } from '../../infra/sqlite/sqliteWorldStore';
import type { SqliteDatabase } from '../ports/sqlite';
import { assessMethod } from '../guidance/candidates';
import type { GameStateSnapshot } from '../../domain/state/types';
import type { ContentEntry } from '../../domain/content/types';
import type { ActorCard } from '../../domain/characters/card';
import { createCampaign } from '../campaign/createCampaign';
import { publishWorldPackage } from '../worldPackage/publish';
import { computePackageContentHash } from '../worldPackage/validate';
import { createWorldRuleConfiguration, requireCompiledRules } from '../content/runtimeRules';
import { actor, harborEntries, location, roles, skill, type HarborRole } from '../content/adventures/harbor';
import { ticket } from '../content/adventures/ticket';
import { prologue } from '../content/adventures/prologue';
import { canonicalJsonOf, sha256HexOf } from './hashing';
import { compileGraph } from './localCompile';

export const currentAdventure = 'crossing-v1' as const;
const books = { 'lantern-v1': (_role: HarborRole) => prologue(), 'crossing-v1': ticket };
export type Edition = keyof typeof books;
type Published = NonNullable<Awaited<ReturnType<SqliteWorldStore['getWorldPackage']>>>;
const digest = (value: unknown) => sha256HexOf(canonicalJsonOf(value));
const mapVersion = (edition: Edition) => `authored-${edition}`;
const entriesFor = (edition: Edition) => {
  const data = books[edition]('clerk');
  return [...harborEntries(), { entryId: 'lore-origin', kind: 'lore' as const, revision: 0,
    provenance: { kind: 'design_fill' as const, sourceFactIds: [], rationale: '随包原创开场' },
    fieldProvenance: {}, visibility: 'public' as const, dependencyIds: [],
    definition: { name: data.model.proposal.title, text: data.source } }];
};
const registry = Object.keys(books) as Edition[];
export const editionForMapping = (mappingVersion: string) => registry.find(k => mapVersion(k) === mappingVersion);
// Deny-only classification also covers a missing package or newer edition.
// Never silently dispatch one of those saves to an online model.
export const isPackagedAdventure = (worldId: string, mappingVersion?: string | null) =>
  /^builtin-[a-z0-9-]+-[a-f0-9]{16}$/.test(worldId) || !!mappingVersion?.startsWith('authored-');
const fingerprint = (edition: Edition) => digest({ edition, entries: entriesFor(edition) });
const worldKey = (edition: Edition) => `builtin-${edition}-${fingerprint(edition).slice(0,16)}`;

// Only for shelving. The authenticated package and plan are still required
// before a single local action can be played.
export function isShippedWorld(worldId: string, normalizeVersion: string): boolean {
  const edition = editionForMapping(normalizeVersion);
  return !!edition && worldId === worldKey(edition);
}

// Cache only the trusted side of the comparison, never a positive decision.
// The live package, projection and full scenario are read on every transition.
let lastBook: { edition: Edition; worldId: string; rules: string; entries: string; source: string; hash: string } | undefined;

async function assertPublished(edition: Edition, pkg: Published) {
  const { manifest: m } = pkg;
  let book = lastBook;
  if (!book || book.edition !== edition || book.worldId !== m.worldId) {
    const expected = entriesFor(edition).map(e => ({ ...e, revision: 1 })).sort((a,b) => a.entryId < b.entryId ? -1 : 1);
    book = { edition, worldId: m.worldId, rules: canonicalJsonOf(createWorldRuleConfiguration(m.worldId, 1, 'daily')),
      entries: canonicalJsonOf(expected), source: sha256HexOf(books[edition]('clerk').source),
      hash: await computePackageContentHash(expected, [], sha256HexOf) };
    lastBook = book;
  }
  if (m.status !== 'published' || m.revision !== 1 || m.mappingVersion !== mapVersion(edition)
    || m.sourceSha256 !== book.source || m.contentHash !== book.hash
    || book.entries !== canonicalJsonOf([...pkg.entries].sort((a,b) => a.entryId < b.entryId ? -1 : 1))
    || pkg.sections.length || m.buildScope || canonicalJsonOf(m.ruleConfiguration) !== book.rules) {
    throw new Error('随包冒险的版本或内容已变化。请回书库检查存档，不会转为联网运行。');
  }
}

async function install(worldStore: SqliteWorldStore, edition: Edition, createdAt: string): Promise<Published> {
  const worldId = worldKey(edition);
  const book = books[edition]('clerk');
  const text = book.source;
  const sourceSha256 = sha256HexOf(text);
  const sourceBytes = utf8Bytes(text).length;
  const normalizeVersion = mapVersion(edition);
  const chapterSplitVersion = 'authored-opening-v1';
  const existing = await worldStore.getWorld(worldId);
  if (existing && (existing.sourceSha256 !== sourceSha256 || existing.normalizeVersion !== normalizeVersion
    || existing.sourceBytes !== sourceBytes)) throw new Error('冒险编号已被其他世界占用，未覆盖。');
  if (!existing) await worldStore.createWorld({ worldId, title: book.model.proposal.title, sourceSha256, sourceBytes,
    normalizeVersion, chapterSplitVersion, buildStatus: 'ready', createdAt, updatedAt: createdAt });
  const previous = await worldStore.getWorldPackage(worldId, 1);
  if (previous) { await assertPublished(edition, previous); return previous; }
  const codePointCount = Array.from(text).length;
  await worldStore.saveImportedSource(worldId, { text, codePointCount, sourceSha256Hex: sourceSha256,
    sourceByteLength: sourceBytes, normalizeVersion, chapterSplitVersion, encoding: 'utf-8', splitStrategy: 'standard',
    chapters: [{ chapterId: 'opening', index: 0, title: book.model.proposal.title,
      startOffset: 0, endOffset: codePointCount, charCount: codePointCount, contentHash: sourceSha256 }], chunks: [] }, createdAt);
  await publishWorldPackage({ worldId, sourceSha256, worldStore, sha256Hex: sha256HexOf, mappingVersion: mapVersion(edition),
    entries: entriesFor(edition), sections: [], rulePreset: 'daily', createdAt });
  const pkg = await worldStore.getWorldPackage(worldId, 1);
  if (!pkg) throw new Error('冒险尚未完整安装，请重试。');
  await assertPublished(edition, pkg);
  return pkg;
}

// Only a static, trusted book can enter this compiler. It neither parses an
// import flag nor uses a mutable campaign title as proof of origin.
function compile(edition: Edition, role: HarborRole, pkg: Published, campaignId: string, createdAt: string,
  originalId = campaignId) {
  const { model, boards } = books[edition](role);
  const { worldId, contentHash: packageContentHash } = pkg.manifest;
  const attributes = role === 'clerk'
    ? { physique: 1, agility: 1, insight: 2, knowledge: 3, willpower: 1, social: 2 }
    : { physique: 2, agility: 2, insight: 2, knowledge: 1, willpower: 2, social: 1 };
  const initialSkills = [skill, role === 'clerk' ? 'skill-accounts' : 'skill-ferry'];
  const protagonist = { actorId: 'pc', kind: 'original' as const, ...roles[role], attributes, initialSkills };
  const intent: CampaignIntentV1 = { schemaVersion: 'campaign-intent-1', setupId: `auth:${originalId}`, intentRevision: 1,
    rawIntent: model.proposal.longTermGoal, normalizedIntent: model.proposal.longTermGoal, goalMode: 'declared',
    protagonistBinding: protagonist, openingAnchor: { worldTimeOrder: 1, locationId: location }, companionBindings: [],
    lengthPreference: 'short', userConstraints: [], requestedCanonTargets: [], knowledgePolicy: 'anchor_projection',
    sourceCoverageBinding: { worldId, packageRevision: 1, coverageWorldTimeOrder: 1, packageContentHash }, createdAt };
  const ctx = { ...intent.sourceCoverageBinding, visibleEntries: pkg.entries,
    ruleBindingHash: digest(requireCompiledRules(pkg.manifest.ruleConfiguration).binding),
    openingActorIds: new Set(['pc']), openingTemplateIds: new Set([actor]), openingLocationId: location,
    protagonistSkills: new Set(initialSkills), availableFactIds: new Set<string>(), protagonistActorId: 'pc',
    presentActorRefs: ['pc', actor, `npc-${actor}`] };
  const compiled = compileGraph({ model, intent, ctx, planId: `auth-${originalId}`, revision: 1, parentRevision: null, createdAt },
    new Map(model.stages.map((stage,i) => [stage.nodeId, boards[i]!])));
  const { contentHash: _hash, ...body } = compiled.artifact;
  body.campaignId = campaignId;
  const artifact = { ...body, contentHash: digest(body) };
  return { plan: compiled.plan, artifact, intent, protagonist, ctx, errors: compiled.errors, title: model.proposal.title };
}


// Static checks use the real card and opening facts, not a hand-written set
// of supposedly executable methods. The production traversal calls this same
// validator again against each *reached* state, including the second ticket.
export function validateAuthoredBoard(plan: CampaignPlanV1, artifact: CampaignContentArtifactV1,
  state: Readonly<GameStateSnapshot>, entries: readonly ContentEntry[], nodeId: string): string[] {
  const cards = (state.cards ?? []).map(c => c.card as ActorCard);
  const playerCard = cards.find(c => c.controller === 'player');
  const id = plan.nodes.find(n => n.nodeId === nodeId)?.situationRef;
  const board = artifact.situations.find(s => s.entryId === id);
  if (!playerCard || !board) return ['随包冒险缺少人物或局面。'];
  const context = { state, playerCard, entries, cardsByName: new Map(cards.map(c => [c.actorId,c])),
    situationStatuses: new Map((state.situations ?? []).map(s => [s.situationId, s])), causalWorldTimeOrder: 1 };
  const executable = board.definition.methods.filter(m => assessMethod(board.entryId,m,context).eligible);
  const baseline = { playerActorId: playerCard.actorId, discoveries: state.discoveries, situations: state.situations,
    relationships: state.relationships, actorAliases: cards.map(c => ({actorId:c.actorId,templateId:c.templateId})) };
  return [...validateCampaignPlan(plan, {
    materializedNodeId: nodeId, visibleWorldEntryIds: new Set(entries.map(e=>e.entryId)),
    openingActorIds: new Set(cards.map(c => c.actorId)), openingTemplateIds: new Set([actor]),
    protagonistSkills: new Set(Object.keys(playerCard.skills)), presentActorRefs: [...cards.map(c => c.actorId),actor],
    availableFactIds: new Set(), knownLocationIds: new Set([location]),
    artifactSituationIds: new Set(artifact.situations.map(s => s.entryId)),
    executableMethodIds: new Set(executable.map(m => m.methodId)), completionBaseline: baseline,
  }, artifact), ...validateOrdinarySuccessCompletion(plan, artifact, baseline, nodeId)];
}

function validate({ plan, artifact, ctx, intent, errors }: ReturnType<typeof compile>, opening: Readonly<GameStateSnapshot>) {
  errors.push(...validateCampaignIntent(intent), ...validateEndingCompletionOrder(plan, artifact),
    ...validateCampaignPlanCausality(plan, artifact));
  if (plan.nodes.length !== artifact.situations.length || plan.nodes.some(n => n.coverage !== 'concrete')
    || plan.startNodeIds.length !== 1) errors.push('随包冒险缺少完整的阶段与局面。');
  for (const node of plan.nodes) {
    errors.push(...validateAuthoredBoard(plan,artifact,opening,ctx.visibleEntries,node.nodeId).map(issue => node.nodeId+': '+issue));
  }
  if (errors.length) throw new Error([...new Set(errors)].join('; '));
}

interface OpenInput { edition?: Edition; db: SqliteDatabase; worldStore: SqliteWorldStore; role: HarborRole; campaignId: string; createdAt: string }
const installs = new WeakMap<SqliteDatabase, Map<Edition, Promise<Published>>>();
export async function openAdventure(input: OpenInput) {
  const { db, worldStore, campaignId, role, createdAt } = input;
  if (!['clerk','pilot'].includes(role) || !/^[a-zA-Z0-9_-]{1,64}$/.test(campaignId)) throw new Error('请选择有效身份。');
  const edition = input.edition ?? currentAdventure;
  if (!registry.includes(edition)) throw new Error('这份随包冒险不在本机目录内。');
  const work = installs.get(db) ?? new Map<Edition, Promise<Published>>();
  installs.set(db, work);
  let pending = work.get(edition);
  if (!pending) {
    pending = install(worldStore, edition, createdAt).finally(() => work.delete(edition));
    work.set(edition, pending);
  }
  const pkg = await pending;
  const built = compile(edition, role, pkg, campaignId, createdAt);
  const { intent, plan, artifact, protagonist, title } = built;
  return createCampaign({ db, worldStore, campaignId, title, worldId: pkg.manifest.worldId, packageRevision: 1,
    anchor: intent.openingAnchor, goal: plan.longTermGoal, createdAt, protagonist,
    adoption: { planStore: new SqliteCampaignPlanStore(db), plan, artifact, intent, sourceTrigger: 'opening_adoption',
      guard: async (_tx, opening) => validate(built, opening) } });
}

export interface AuthoredBinding { edition: Edition; role: HarborRole; hash: string }

// Last trusted compile only. Identity inputs include the two remapped IDs;
// compare the actual plan, intent and artifact again even for the same IDs.
let lastCompile: { key: string; plan: string; artifact: string; intent: string } | undefined;

// save-10 rekeys the plan and artifact only when a restored identifier is
// occupied; clue IDs and the setup identity intentionally remain stable.
export async function authenticateAdventure(pkg: Published, campaignId: string, plan: CampaignPlanV1 | undefined,
  artifacts: readonly CampaignContentArtifactV1[], intent: CampaignIntentV1 | undefined): Promise<AuthoredBinding | null> {
  const edition = editionForMapping(pkg.manifest.mappingVersion);
  if (!edition) {
    if (isPackagedAdventure(pkg.manifest.worldId, pkg.manifest.mappingVersion)) {
      throw new Error('缺少这份存档对应的随包冒险。请使用原来的版本，不会改用在线模型。');
    }
    return null;
  }
  await assertPublished(edition, pkg);
  const mismatch = () => new Error('这份存档与随包冒险不一致。未执行行动，也不会切换到模型。');
  if (!plan || !intent || !intent.setupId.startsWith('auth:') || !artifacts[0] || artifacts.length !== 1) throw mismatch();
  const originalId = intent.setupId.slice(5);
  const role = intent.protagonistBinding.initialSkills?.includes('skill-accounts') ? 'clerk' : 'pilot';
  const key = JSON.stringify([edition, role, pkg.manifest.worldId, pkg.manifest.contentHash,
    campaignId, intent.createdAt, originalId, plan.planId, artifacts[0].artifactId]);
  let proof = lastCompile;
  if (!proof || proof.key !== key) {
    const expected = compile(edition, role, pkg, campaignId, intent.createdAt, originalId);
    const allowImport = (found: string, original: string) =>
      found.startsWith(original) && /^(?::import:[0-9a-f]{16})*$/.test(found.slice(original.length));
    if (!allowImport(plan.planId, expected.plan.planId) || !allowImport(artifacts[0].artifactId, expected.artifact.artifactId)) throw mismatch();
    const { contentHash: _plan, ...planBody } = expected.plan;
    const { contentHash: _artifact, ...artifactBody } = expected.artifact;
    planBody.planId = artifactBody.planId = plan.planId;
    planBody.contentArtifactRefs = [artifactBody.artifactId = artifacts[0].artifactId];
    proof = { key, intent: canonicalJsonOf(expected.intent),
      plan: canonicalJsonOf({ ...planBody, contentHash: digest(planBody) }),
      artifact: canonicalJsonOf({ ...artifactBody, contentHash: digest(artifactBody) }) };
    if (key.length <= 4096) lastCompile = proof;
  }
  if (proof.intent !== canonicalJsonOf(intent) || proof.plan !== canonicalJsonOf(plan)
    || proof.artifact !== canonicalJsonOf(artifacts[0])) throw mismatch();
  return { edition, role, hash: digest([edition, plan.contentHash, artifacts[0].contentHash]) };
}
