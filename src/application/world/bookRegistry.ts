/**
 * Pass 0 whole-book entity registry (1M resident plan §4.3).
 *
 * One request over the byte-stable whole-book prefix produces the book-wide
 * character/faction/location/ability inventory; it lands as entity SEEDS via
 * the existing upsertEntity and a rule_mapping job checkpoint (idempotent by
 * content hash + registry version). The compact registry summary is then
 * injected into every resident scope instruction so later extraction units
 * prefer established keys and cross-group entity fragmentation drops.
 *
 * The model only PROPOSES: local code whitelists types, drops malformed
 * entries and never lets the registry bypass any validation gate.
 */
import type { LlmRequest, LlmResponse } from '../llm/types';
import { parseStructuredOutput } from '../llm/structuredOutput';
import type { WorldStore } from '../ports/worldStore';
import type { StoredEntity } from '../ports/worldStore';
import { entityIdFor } from './extraction';
import type { ReasoningEffort } from '../worldBuild/groupPlanner';
import { DEFAULT_MODEL_BUDGET, estimateTokens } from '../worldBuild/groupPlanner';
import { governWorldBuildRequest, type WorldBuildRequestGovernance } from '../worldBuild/llmRequest';
import { resolveProfileCapabilitiesWithDefaults } from '../llm/modelCapabilityDefaults';
import type { SourceStore } from '../ports/sourceStore';
import type { SourceChunk, SourceChapter } from '../../domain/world/types';
import {
  TxtDocumentAgent,
  createAgentWorkingMemory,
  serializeWorkingMemory,
  splitSegmentBodyIntoWindows,
  updateWorkingMemoryFromEntities,
} from '../worldBuild/txtDocumentAgent';

export const BOOK_REGISTRY_VERSION = 'book-registry-2';
/** Pass 0 output stays a bounded inventory (plan §4.3: "输出 ≤8K"). */
export const REGISTRY_MAX_OUTPUT_TOKENS = 8_192;
/** Registry thinking task (plan §4.3: GLM high / DeepSeek thinking). */
export const REGISTRY_REASONING_EFFORT: ReasoningEffort = 'high';
/** Compact summary budget: enough keys to steer extraction, never the book. */
export const REGISTRY_SUMMARY_MAX_ENTITIES = 80;

const ENTITY_TYPES = ['character', 'faction', 'location', 'item', 'ability', 'rule', 'event'] as const;

const REGISTRY_SYSTEM = [
  'You are ShineWord Book Registrar. You read the WHOLE Chinese novel provided as numbered segments (each header looks like [S<segmentNumber> <chapterTitle>]) and output exactly one JSON object, no prose.',
  'Schema: {"entities":[{"key":string,"type":"character|faction|location|item|ability|rule|event","name":string,"aliases":string[]}]}',
  'Rules:',
  '- List the IMPORTANT recurring characters, factions, locations and power/ability systems of the whole book.',
  '- key is a short stable identifier reused to refer to this entity; use the most common name as key and name.',
  '- aliases list other spellings/names used in the book; keep each list short.',
  '- Prefer precision over recall: at most ~120 entities for a long book, fewer for a short one.',
  '- Never invent entities that do not appear in the text.',
].join('\n');

export interface RegistryEntity {
  entityKey: string;
  type: StoredEntity['type'];
  name: string;
  aliases: readonly string[];
}

export interface BookRegistry {
  entities: RegistryEntity[];
  /** True when the checkpoint job was reused without a new request. */
  reused: boolean;
}

interface RawRegistry {
  entities?: Array<{ key?: unknown; type?: unknown; name?: unknown; aliases?: unknown }>;
}

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

/**
 * Compact, deterministic summary for the scope instruction: "key:type" pairs
 * joined by commas. Bounded so the per-unit instruction stays a few hundred
 * tokens regardless of registry size.
 */
export function registrySummaryFor(entities: readonly RegistryEntity[]): string {
  return entities
    .slice(0, REGISTRY_SUMMARY_MAX_ENTITIES)
    .map(entity => `${entity.entityKey}:${entity.type}`)
    .join('，');
}

export function registryJobId(worldId: string): string {
  return `job-registry-${worldId}`;
}

export interface BuildBookRegistryInput {
  worldStore: WorldStore;
  /** Provider completion fn (the same one the extractors use). */
  complete: (request: LlmRequest) => Promise<LlmResponse>;
  /** Whole-book segments, SAME assembly as the resident prefix (§4.2). */
  segmentBody: string;
  worldId: string;
  modelFingerprint: string;
  createdAt: string;
  /** Content identity of the book (chunk ids + spans). */
  contentHash: string;
  maxOutputTokens?: number;
  reasoningEffort?: ReasoningEffort;
  governance?: WorldBuildRequestGovernance;
  /**
   * Hard single-window input token ceiling. When `segmentBody` exceeds this
   * limit, `buildBookRegistry` automatically switches to multi-step windowed
   * registration with rolling compacted working memory so it can never
   * overflow the model context window.
   */
  maxSingleWindowTokens?: number;
}

/**
 * Registry checkpoint payload: only the inventory itself (key/type/name/
 * aliases) - the same fields that already live in the entities table. No
 * novel prose, no provider response text.
 */
function registryResultJson(entities: readonly RegistryEntity[]): string {
  return JSON.stringify({
    entities: entities.map(entity => ({
      entityKey: entity.entityKey, type: entity.type, name: entity.name, aliases: entity.aliases,
    })),
  });
}

export async function buildBookRegistry(input: BuildBookRegistryInput): Promise<BookRegistry> {
  const jobId = registryJobId(input.worldId);
  const checkpointVersion = input.governance
    ? `${BOOK_REGISTRY_VERSION}#${input.governance.profile.reasoningTier ?? 'low'}`
    : BOOK_REGISTRY_VERSION;
  const existing = await input.worldStore.getJob(input.worldId, jobId);
  if (existing?.status === 'done' && existing.contentHash === input.contentHash
    && existing.extractorVersion === checkpointVersion && existing.resultJson) {
    const stored = JSON.parse(existing.resultJson) as {
      entities?: Array<{ entityKey?: unknown; key?: unknown; type?: unknown; name?: unknown; aliases?: unknown }>;
    };
    // Legacy checkpoints serialized the field as `key` (registry-1 bug): map
    // both spellings so reuse never yields entities with undefined keys.
    const entities: RegistryEntity[] = [];
    const seen = new Set<string>();
    for (const candidate of stored.entities ?? []) {
      const key = typeof candidate.entityKey === 'string' && candidate.entityKey.trim().length > 0
        ? candidate.entityKey.trim()
        : typeof candidate.key === 'string' && candidate.key.trim().length > 0 ? candidate.key.trim() : null;
      const type = typeof candidate.type === 'string' ? candidate.type : null;
      const name = typeof candidate.name === 'string' ? candidate.name : null;
      if (!key || !type || !name) continue;
      const dedupe = `${type}:${key}`;
      if (seen.has(dedupe)) continue;
      seen.add(dedupe);
      entities.push({
        entityKey: key,
        type: type as RegistryEntity['type'],
        name,
        aliases: Array.isArray(candidate.aliases)
          ? candidate.aliases.filter((alias): alias is string => typeof alias === 'string')
          : [],
      });
    }
    return { entities, reused: true };
  }

  const resolvedContext = input.governance
    ? resolveProfileCapabilitiesWithDefaults(input.governance.profile).contextWindow
    : 1_048_576;
  const singleWindowLimit = Math.max(
    1_024,
    input.maxSingleWindowTokens ?? Math.min(Math.floor(resolvedContext * 0.55), 180_000),
  );
  const bodyTokens = estimateTokens(input.segmentBody);
  const windows = bodyTokens > singleWindowLimit
    ? splitSegmentBodyIntoWindows(input.segmentBody, singleWindowLimit)
    : [{ ord: 0, body: input.segmentBody, segmentCount: 1, estimatedTokens: bodyTokens }];

  let lastUsage: LlmResponse['usage'] | undefined;
  let entities: RegistryEntity[];

  if (windows.length === 1) {
    const window = windows[0]!;
    const baseRequest: LlmRequest = {
      role: 'WorldMapper',
      system: REGISTRY_SYSTEM,
      user: window.body,
      maxOutputTokens: input.maxOutputTokens ?? REGISTRY_MAX_OUTPUT_TOKENS,
      jsonMode: true,
      reasoningEffort: input.reasoningEffort ?? REGISTRY_REASONING_EFFORT,
    };
    const logicalId = `world-registry:${input.governance?.runId ?? 'direct'}:${input.worldId}:${input.contentHash}`;
    const request = input.governance
      ? governWorldBuildRequest({
        request: baseRequest,
        requestKind: 'registry',
        logicalRequestId: logicalId,
        governance: input.governance,
      })
      : baseRequest;
    const response = await input.complete(request);
    lastUsage = response.usage;
    const raw = parseStructuredOutput<RawRegistry>(response.text, { label: 'BookRegistrar output' }).value;
    const windowEntities: RegistryEntity[] = [];
    const seenKeys = new Set<string>();
    for (const candidate of raw.entities ?? []) {
      const key = asString(candidate.key);
      const name = asString(candidate.name);
      const type = asString(candidate.type);
      if (!key || !name || !type) continue;
      if (!ENTITY_TYPES.includes(type as (typeof ENTITY_TYPES)[number])) continue;
      const dedupeKey = `${type}:${key}`;
      if (seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);
      windowEntities.push({
        entityKey: key,
        type: type as RegistryEntity['type'],
        name,
        aliases: Array.isArray(candidate.aliases)
          ? candidate.aliases.filter((alias): alias is string => typeof alias === 'string' && alias.trim().length > 0)
          : [],
      });
    }
    entities = windowEntities;
  } else {
    // Multi-window registration runs through TxtDocumentAgent (bounded windows,
    // rolling compacted memory, cross-window entity rules and closure coverage)
    // with 1 request per planned window (no extra tool rounds in registry mode).
    const fullChars: string[] = [];
    const chapters: SourceChapter[] = [];
    const chunks: SourceChunk[] = [];
    let offset = 0;
    for (const w of windows) {
      const cpLen = Array.from(w.body).length;
      fullChars.push(...Array.from(w.body));
      chapters.push({
        chapterId: `reg-ch-${w.ord}`, index: w.ord, title: `登记窗口 ${w.ord + 1}`,
        startOffset: offset, endOffset: offset + cpLen, charCount: cpLen, contentHash: `reg-h-${w.ord}`,
      });
      chunks.push({
        chunkId: `reg-chunk-${w.ord}`, chapterId: `reg-ch-${w.ord}`, chunkIndex: 0,
        startOffset: offset, endOffset: offset + cpLen, charCount: cpLen,
        contentHash: `reg-${w.ord}-${w.estimatedTokens}`,
      });
      offset += cpLen;
    }
    const windowStore = {
      async getChapters() { return chapters; },
      async getChunks() { return chunks; },
      async readRange(_id: string, start: number, end: number) { return fullChars.slice(start, end).join(''); },
    } as unknown as SourceStore;
    const budget = {
      ...DEFAULT_MODEL_BUDGET,
      contextWindowTokens: Math.max(resolvedContext, singleWindowLimit * 4),
      maxContentOutputTokens: input.maxOutputTokens ?? REGISTRY_MAX_OUTPUT_TOKENS,
      reasoningReserveTokens: 0,
      reserveTokens: 0,
    };
    const agentResult = await new TxtDocumentAgent().analyzeDocument({
      sourceStore: windowStore,
      sourceId: `registry-${input.worldId}`,
      worldId: input.worldId,
      complete: input.complete,
      governance: input.governance,
      budget,
      windowOptions: {
        maxWindowInputTokens: singleWindowLimit,
        respectArtifactLimit: false,
        promptOverheadTokens: 500,
        workingMemoryTokens: 1_500,
        tocHeaderTokens: 800,
      },
      maxToolRoundsPerWindow: 0,
      windowSystemPrompt: REGISTRY_SYSTEM,
      maxOutputTokensPerWindow: input.maxOutputTokens ?? REGISTRY_MAX_OUTPUT_TOKENS,
      reasoningEffortPerWindow: input.reasoningEffort ?? REGISTRY_REASONING_EFFORT,
      requestRole: 'WorldMapper',
      governanceRequestKind: 'registry',
      logicalRequestPrefix: `world-registry:${input.governance?.runId ?? 'direct'}:${input.worldId}:${input.contentHash}`,
      maxRequests: windows.length * 2 + 4,
    });
    if (!agentResult.metrics.coverageComplete) {
      throw new Error('BookRegistrar window coverage incomplete; checkpoint not marked done.');
    }
    lastUsage = agentResult.lastUsage;
    entities = agentResult.entities.map(item => ({
      entityKey: item.entityKey,
      type: item.type,
      name: item.name,
      aliases: item.aliases ?? [],
    }));
  }

  // Entity seeds through the existing upsert - entityMerge logic unchanged.
  for (const entity of entities) {
    await input.worldStore.upsertEntity({
      worldId: input.worldId,
      entityId: entityIdFor(input.worldId, entity.entityKey),
      type: entity.type,
      name: entity.name,
      firstSeenChapterId: null,
      aliases: [entity.name, ...entity.aliases],
    }, input.createdAt);
  }

  await input.worldStore.upsertJob({
    worldId: input.worldId,
    jobId,
    kind: 'rule_mapping',
    targetId: null,
    status: 'done',
    attempts: (existing?.attempts ?? 0) + 1,
    contentHash: input.contentHash,
    extractorVersion: checkpointVersion,
    modelFingerprint: input.modelFingerprint,
    usageJson: lastUsage ? JSON.stringify(lastUsage) : null,
    resultJson: registryResultJson(entities),
    error: null,
    createdAt: existing?.createdAt ?? input.createdAt,
    updatedAt: input.createdAt,
  }, input.createdAt);

  return { entities, reused: false };
}
