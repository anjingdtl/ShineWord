import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ApiProfile, ReasoningDialect, ReasoningTier, SecretStore } from '../../src/application/llm/types';
import { normalizeStoredApiProfile } from '../../src/application/llm/profileMigration';
import { resolveDefaultCapabilitiesForModel } from '../../src/application/llm/modelCapabilityDefaults';

const PROFILE_KEY = 'shineword.api.profile.v1';
const PROFILES_KEY = 'shineword.api.profiles.v2';
/** Raw copy of a collection we could not read completely, kept so recovery stays possible. */
const DAMAGED_BACKUP_KEY = 'shineword.api.profiles.v2.damaged-backup';

interface ApiProfileCollection {
  activeId: string | null;
  profiles: ApiProfile[];
}

const EMPTY_COLLECTION: ApiProfileCollection = { activeId: null, profiles: [] };

/**
 * Why the stored collection could not be used.
 *  - unavailable: the store itself failed (timeout, I/O). Nothing may be written.
 *  - damaged: stored text exists but cannot be read completely. Reads fail loudly,
 *    and replacing it is only allowed after the player was told what it means.
 */
export type ProfileStoreFailure = 'unavailable' | 'damaged';

export class ProfileStoreError extends Error {
  readonly kind: ProfileStoreFailure;
  readonly cause?: unknown;
  constructor(kind: ProfileStoreFailure, message: string, cause?: unknown) {
    super(message);
    this.name = 'ProfileStoreError';
    this.kind = kind;
    this.cause = cause;
  }
}

/** What a damaged collection still holds. `raw` is never logged and never leaves the device. */
export interface DamagedCollection {
  intact: ApiProfile[];
  unreadable: number;
  unreadableText: boolean;
  raw: string;
}

interface LoadedCollection {
  collection: ApiProfileCollection;
  damaged: DamagedCollection | null;
}

function unavailable(message: string, cause?: unknown): ProfileStoreError {
  return new ProfileStoreError('unavailable', message, cause);
}

async function readStored(key: string): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(key);
  } catch (error) {
    // A read that did not answer is not an empty collection. Nothing is written.
    throw unavailable('读取已保存的模型配置失败，请稍后重试。这次没有改动任何配置。', error);
  }
}

async function readCollection(): Promise<LoadedCollection> {
  const raw = await readStored(PROFILES_KEY);
  if (raw) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return { collection: EMPTY_COLLECTION, damaged: { intact: [], unreadable: 0, unreadableText: true, raw } };
    }
    const stored = parsed as { activeId?: unknown; profiles?: unknown } | null;
    const list = stored && Array.isArray(stored.profiles) ? stored.profiles : null;
    if (!list) return { collection: EMPTY_COLLECTION, damaged: { intact: [], unreadable: 0, unreadableText: true, raw } };
    const intact: ApiProfile[] = [];
    let unreadable = 0;
    for (const item of list) {
      try {
        intact.push(normalizeStoredApiProfile(item));
      } catch {
        unreadable += 1;
      }
    }
    const activeIdRaw = stored ? stored.activeId : null;
    const activeId = typeof activeIdRaw === 'string' ? activeIdRaw : null;
    const collection = { activeId, profiles: intact };
    return { collection, damaged: unreadable ? { intact, unreadable, unreadableText: false, raw } : null };
  }
  const legacy = await readStored(PROFILE_KEY);
  if (!legacy) return { collection: EMPTY_COLLECTION, damaged: null };
  let profile: ApiProfile;
  try {
    profile = normalizeStoredApiProfile(JSON.parse(legacy));
  } catch {
    return { collection: EMPTY_COLLECTION, damaged: { intact: [], unreadable: 1, unreadableText: true, raw: legacy } };
  }
  const collection = { activeId: profile.id, profiles: [profile] };
  await persistCollection(collection);
  return { collection, damaged: null };
}

async function persistCollection(collection: ApiProfileCollection): Promise<void> {
  try {
    await AsyncStorage.setItem(PROFILES_KEY, JSON.stringify(collection));
  } catch (error) {
    throw unavailable('保存模型配置失败，请稍后重试。原有配置没有被改动。', error);
  }
  // Keep the legacy active-profile mirror for older readers; v2 owns selection,
  // so a mirror that could not be written never invalidates the saved record.
  const active = collection.profiles.find(profile => profile.id === collection.activeId);
  if (!active) return;
  try {
    await AsyncStorage.setItem(PROFILE_KEY, JSON.stringify(active));
  } catch {
    /* v2 is the committed record; the mirror is refreshed on the next successful write. */
  }
}

function damagedReadError(damaged: DamagedCollection): ProfileStoreError {
  const detail = damaged.unreadableText
    ? '已保存的模型配置无法解析'
    : `已保存的模型配置中有 ${damaged.unreadable} 条读不出来`;
  return new ProfileStoreError('damaged', `Stored API profile is invalid. ${detail}，需要在模型连接页确认后才能替换。`);
}

function damagedReplaceError(damaged: DamagedCollection): ProfileStoreError {
  const detail = damaged.unreadableText
    ? '已保存的模型配置无法解析'
    : `已保存的模型配置中有 ${damaged.unreadable} 条读不出来，其余 ${damaged.intact.length} 条完好`;
  return new ProfileStoreError(
    'damaged',
    `${detail}。这次没有改动任何配置。确认后才会保留完好的配置、把读不出来的原文另存备份，再保存新的连接。`,
  );
}

export async function listApiProfiles(): Promise<ApiProfile[]> {
  const { collection, damaged } = await readCollection();
  if (damaged) throw damagedReadError(damaged);
  return collection.profiles;
}

export async function selectApiProfile(id: string): Promise<ApiProfile> {
  const { collection, damaged } = await readCollection();
  if (damaged) throw damagedReadError(damaged);
  const profile = collection.profiles.find(item => item.id === id);
  if (!profile) throw new Error('这条 API 配置已不存在，请刷新后重试。');
  await persistCollection({ ...collection, activeId: id });
  return profile;
}

/**
 * 1M-class presets start at the lowest product reasoning tier. The unified
 * policy and request budget kernel choose per-request reserve/output grants.
 */
export interface ModelPreset {
  id: string;
  label: string;
  model: string;
  profile: Omit<ApiProfile, 'id' | 'name' | 'endpoint' | 'keyRef' | 'model'>;
}

export const MODEL_PRESETS: readonly ModelPreset[] = [
  {
    id: 'deepseek-v4.1-flash',
    label: 'DeepSeek V4.1 Flash（1M）',
    // Official display name != wire ID. Verified 2026-09-30:
    // https://api-docs.deepseek.com/api/list-models/
    // https://api-docs.deepseek.com/api/create-chat-completion/
    model: 'deepseek-flash',
    profile: {
      capabilities: {
        supportsJson: true,
        supportsStreaming: false,
        reportsUsage: true,
        contextWindow: 1_048_576,
        maxOutputTokens: 393_216,
        supportsPromptCache: true,
      },
      contentOutputTokens: 16_384,
      reasoningTier: 'low',
      reasoningDialect: 'deepseek',
      concurrency: 2,
    },
  },
  {
    id: 'glm-5.3-flash',
    label: 'GLM-5.3-Flash（1M）',
    model: 'glm-5.3-flash',
    profile: {
      capabilities: {
        supportsJson: true,
        supportsStreaming: true,
        reportsUsage: true,
        contextWindow: 1_048_576,
        maxOutputTokens: 131_072,
        supportsPromptCache: true,
      },
      contentOutputTokens: 16_384,
      reasoningTier: 'low',
      concurrency: 3,
      tpm: 3_000_000,
    },
  },
  {
    id: 'minimax-m3.1-flash-preview',
    label: 'MiniMax M3.1 Flash（1M）',
    // Wire id re-verified 2026-10-26 via GET /models on api.minimaxi.com:
    // the provider dropped the '-Preview' suffix from the id.
    model: 'MiniMax-M3.1-Flash',
    profile: {
      capabilities: {
        // The official OpenAI-compatible schema documents streaming and usage,
        // but does not expose response_format/json_object for this endpoint.
        supportsJson: false,
        supportsStreaming: true,
        reportsUsage: true,
        contextWindow: 1_000_000,
        maxOutputTokens: 524_288,
        supportsPromptCache: true,
      },
      contentOutputTokens: 16_384,
      reasoningTier: 'low',
      reasoningDialect: 'generic',
    },
  },
];

export function presetById(presetId: string | undefined): ModelPreset | null {
  if (!presetId) return null;
  return MODEL_PRESETS.find(preset => preset.id === presetId) ?? null;
}

export async function loadApiProfile(): Promise<ApiProfile | null> {
  const { collection, damaged } = await readCollection();
  if (damaged) throw damagedReadError(damaged);
  return collection.profiles.find(profile => profile.id === collection.activeId) ?? null;
}

export interface ProfileStoreStatus {
  profiles: ApiProfile[];
  damaged: { intact: number; unreadable: number; unreadableText: boolean } | null;
}

/** Read-only inspection for screens that must explain a damaged collection instead of failing. */
export async function inspectApiProfiles(): Promise<ProfileStoreStatus> {
  const { collection, damaged } = await readCollection();
  return {
    profiles: collection.profiles,
    damaged: damaged
      ? { intact: damaged.intact.length, unreadable: damaged.unreadable, unreadableText: damaged.unreadableText }
      : null,
  };
}

/** The raw text of a collection that was replaced after an explicit recovery decision. */
export async function loadDamagedBackup(): Promise<string | null> {
  return readStored(DAMAGED_BACKUP_KEY);
}

export interface SaveApiProfileInput {
  /** null explicitly creates a record, including another account at the same endpoint. */
  id?: string | null;
  name?: string;
  endpoint: string;
  model: string;
  reasoningTier: ReasoningTier;
  /** Preset capabilities/reasoning/concurrency; custom when omitted. */
  presetId?: string;
  contextWindowTokens?: number;
  maxOutputTokens?: number;
  reasoningDialect?: ReasoningDialect;
  /**
   * Set only after the player was told what a damaged collection means and chose to replace it.
   * Intact profiles are kept and the unreadable text is backed up before anything is replaced.
   */
  recoverDamaged?: boolean;
}

/**
 * References a new record may never take: the legacy default slot, every reference a readable
 * record owns, and every reference that appears in text we could not read.
 */
function reservedReferences(collection: ApiProfileCollection, damaged: DamagedCollection | null): Set<string> {
  const reserved = new Set<string>(['default', 'llm.default']);
  for (const profile of collection.profiles) {
    reserved.add(profile.id);
    reserved.add(profile.keyRef);
  }
  if (damaged) {
    for (const match of damaged.raw.matchAll(/"keyRef"\s*:\s*"([^"]*)"/g)) reserved.add(match[1]);
    for (const match of damaged.raw.matchAll(/"id"\s*:\s*"([^"]*)"/g)) reserved.add(`llm.${match[1]}`);
  }
  return reserved;
}

function allocateId(reserved: Set<string>): string {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const id = `api-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    if (!reserved.has(id) && !reserved.has(`llm.${id}`)) return id;
  }
  throw unavailable('无法为新的连接分配独立的凭据引用，这次没有改动任何配置。');
}

function buildApiProfile(
  input: SaveApiProfileInput,
  existing: ApiProfile | undefined,
  reserved: Set<string>,
): { profile: ApiProfile; endpointChanged: boolean } {
  const endpoint = input.endpoint.trim();
  const model = input.model.trim();
  if (!endpoint || !model) throw new Error('Endpoint and model are required.');
  if (input.reasoningTier !== 'low' && input.reasoningTier !== 'high' && input.reasoningTier !== 'max') {
    throw new Error('A supported reasoning tier (low, high, max) must be selected before saving.');
  }
  if (input.reasoningDialect !== undefined
    && input.reasoningDialect !== 'deepseek' && input.reasoningDialect !== 'glm'
    && input.reasoningDialect !== 'generic' && input.reasoningDialect !== 'unsupported') {
    throw new Error('The reasoning parameter protocol is invalid.');
  }

  const preset = presetById(input.presetId);
  const modelDefaults = resolveDefaultCapabilitiesForModel(model);
  for (const [label, value] of [
    ['上下文窗口', input.contextWindowTokens],
    ['最大输出 Token', input.maxOutputTokens],
  ] as const) {
    if (value !== undefined && (!Number.isInteger(value) || value < 1)) {
      throw new Error(`${label}必须是大于 0 的整数，留空将使用模型默认值。`);
    }
  }
  // A record that already exists keeps its own id and credential reference only
  // while its endpoint stays the same. Changing the endpoint allocates a fresh
  // credential slot so the previous provider's secret can never be reused or
  // overwritten across endpoints.
  const endpointChanged = existing !== undefined && endpoint !== existing.endpoint.trim();
  const id = existing?.id ?? allocateId(reserved);
  const keyRef = existing && !endpointChanged
    ? existing.keyRef
    : existing
      ? `llm.${allocateId(reserved)}`
      : `llm.${id}`;
  const profile: ApiProfile = {
    id,
    name: input.name?.trim() || (preset ? preset.label : model),
    endpoint,
    model,
    keyRef,
    ...(preset
      ? {
        ...preset.profile,
        capabilities: {
          ...preset.profile.capabilities,
          contextWindow: preset.profile.capabilities.contextWindow ?? modelDefaults.contextWindow,
          maxOutputTokens: preset.profile.capabilities.maxOutputTokens ?? modelDefaults.maxOutputTokens,
        },
      }
      : {
        capabilities: {
          supportsJson: true,
          supportsStreaming: false,
          reportsUsage: true,
          contextWindow: input.contextWindowTokens ?? modelDefaults.contextWindow,
          maxOutputTokens: input.maxOutputTokens ?? modelDefaults.maxOutputTokens,
          supportsPromptCache: modelDefaults.supportsPromptCache,
        },
        reasoningDialect: modelDefaults.reasoningDialect,
      }),
    reasoningTier: input.reasoningTier,
    ...(input.reasoningDialect ? { reasoningDialect: input.reasoningDialect } : {}),
  };
  if (input.contextWindowTokens !== undefined) profile.capabilities = { ...profile.capabilities, contextWindow: input.contextWindowTokens };
  if (input.maxOutputTokens !== undefined) profile.capabilities = { ...profile.capabilities, maxOutputTokens: input.maxOutputTokens };
  return { profile, endpointChanged };
}

async function prepareProfile(
  input: SaveApiProfileInput,
): Promise<{ profile: ApiProfile; endpointChanged: boolean; collection: ApiProfileCollection; damaged: DamagedCollection | null }> {
  // An unavailable store throws here: a save never continues on an assumed empty collection.
  const { collection, damaged } = await readCollection();
  if (damaged && input.recoverDamaged !== true) throw damagedReplaceError(damaged);
  const existing = input.id
    ? collection.profiles.find(profile => profile.id === input.id)
    : input.id === null ? undefined
      : collection.profiles.find(profile => profile.endpoint === input.endpoint.trim() && profile.model === input.model.trim());
  if (input.id && !existing) throw new Error('这条 API 配置已不存在，请重新添加。');
  const { profile, endpointChanged } = buildApiProfile(input, existing, reservedReferences(collection, damaged));
  return { collection, damaged, profile, endpointChanged };
}

async function backUpDamaged(damaged: DamagedCollection): Promise<void> {
  try {
    await AsyncStorage.setItem(DAMAGED_BACKUP_KEY, damaged.raw);
  } catch (error) {
    throw unavailable('没能备份读不出来的配置原文，这次没有改动任何配置。', error);
  }
}

async function publishProfile(
  profile: ApiProfile,
  collection: ApiProfileCollection,
  damaged: DamagedCollection | null,
): Promise<void> {
  // The unreadable text is preserved before anything replaces it, so recovery stays possible.
  if (damaged) await backUpDamaged(damaged);
  const profiles = collection.profiles.filter(item => item.id !== profile.id);
  profiles.push(profile);
  await persistCollection({ activeId: profile.id, profiles });
}

export async function saveApiProfile(input: SaveApiProfileInput): Promise<ApiProfile> {
  const { profile, collection, damaged } = await prepareProfile(input);
  await publishProfile(profile, collection, damaged);
  return profile;
}

/** Publish the profile only after its Keychain credential is available. */
export async function saveConfiguredApiProfile(
  input: SaveApiProfileInput,
  apiKey: string,
  secrets: SecretStore,
): Promise<ApiProfile> {
  const { profile, endpointChanged, collection, damaged } = await prepareProfile(input);
  const trimmedKey = apiKey.trim();
  const ownsRef = !endpointChanged && collection.profiles.some(item => item.keyRef === profile.keyRef);
  if (!trimmedKey && !ownsRef) {
    // A new connection — or an edited record pointed at a different endpoint —
    // never inherits a credential, not even one left in its own slot.
    throw new Error(
      endpointChanged
        ? '更换端点后不能沿用原密钥，请重新输入新端点的 API Key（将只写入系统 Keychain）。'
        : '请输入 API Key（将只写入系统 Keychain）。',
    );
  }
  let previous: string | null = null;
  let wrote = false;
  if (trimmedKey) {
    previous = ownsRef ? await secrets.get(profile.keyRef) : null;
    await secrets.set(profile.keyRef, trimmedKey);
    wrote = true;
  } else if (!await secrets.get(profile.keyRef)) {
    throw new Error('请输入 API Key（将只写入系统 Keychain）。');
  }
  try {
    await publishProfile(profile, collection, damaged);
  } catch (error) {
    if (wrote) await restoreSecret(secrets, profile.keyRef, previous);
    throw error;
  }
  return profile;
}

/** Best effort: a save that could not publish must not leave a rotated or orphaned credential. */
async function restoreSecret(secrets: SecretStore, keyRef: string, previous: string | null): Promise<void> {
  try {
    if (previous === null) {
      if (typeof secrets.delete === 'function') await secrets.delete(keyRef);
    } else {
      await secrets.set(keyRef, previous);
    }
  } catch {
    /* The publish error is the one the player needs; the credential slot is reported by the next save. */
  }
}
