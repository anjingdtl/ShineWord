/**
 * Default model capability resolution (1M context window + model-matched output ceilings).
 *
 * Product defaults:
 * - Default context window across modern LLMs is 1M tokens (1_048_576).
 * - Default maxOutputTokens matches the LLM family (e.g. DeepSeek = 384K / 393_216,
 *   MiniMax = 512K / 524_288, GLM / Claude / GPT-5 = 128K / 131_072, fallback = 64K / 65_536).
 * - Explicit user-declared positive values ALWAYS win.
 * - Explicit invalid values (e.g. 0, negative, non-integer) are preserved verbatim so
 *   downstream validation rejects them loudly rather than silently masking bad input.
 */
import type { ReasoningDialect } from './types';

export const DEFAULT_CONTEXT_WINDOW_TOKENS = 1_048_576;
export const DEFAULT_MAX_OUTPUT_TOKENS = 65_536;

export const DEEPSEEK_DEFAULT_MAX_OUTPUT_TOKENS = 393_216;
export const MINIMAX_DEFAULT_CONTEXT_WINDOW_TOKENS = 1_000_000;
export const MINIMAX_DEFAULT_MAX_OUTPUT_TOKENS = 524_288;
export const GLM_DEFAULT_MAX_OUTPUT_TOKENS = 131_072;
export const CLAUDE_DEFAULT_MAX_OUTPUT_TOKENS = 131_072;
export const OPENAI_DEFAULT_MAX_OUTPUT_TOKENS = 131_072;
export const GEMINI_DEFAULT_MAX_OUTPUT_TOKENS = 65_536;
export const QWEN_DEFAULT_MAX_OUTPUT_TOKENS = 65_536;

export type ModelCapabilityFamily =
  | 'deepseek'
  | 'minimax'
  | 'glm'
  | 'claude'
  | 'openai'
  | 'gemini'
  | 'qwen'
  | 'default';

export interface ModelDefaultCapabilities {
  family: ModelCapabilityFamily;
  contextWindow: number;
  maxOutputTokens: number;
  reasoningDialect: Exclude<ReasoningDialect, 'unsupported'>;
  supportsPromptCache: boolean;
}

/**
 * Resolve default context window and max output ceiling from the wire model name
 * (case-insensitive). Covers official & proxy spellings such as `deepseek-flash`,
 * `DeepSeek-Flash`, `deepseek-chat`, `GLM-5.3-Flash`, `MiniMax-M3.1-Flash`, etc.
 */
export function resolveDefaultCapabilitiesForModel(model: string | undefined): ModelDefaultCapabilities {
  const normalized = (model ?? '').trim().toLowerCase();
  if (normalized.includes('deepseek')) {
    return {
      family: 'deepseek',
      contextWindow: DEFAULT_CONTEXT_WINDOW_TOKENS,
      maxOutputTokens: DEEPSEEK_DEFAULT_MAX_OUTPUT_TOKENS,
      reasoningDialect: 'deepseek',
      supportsPromptCache: true,
    };
  }
  if (normalized.includes('minimax')) {
    return {
      family: 'minimax',
      contextWindow: MINIMAX_DEFAULT_CONTEXT_WINDOW_TOKENS,
      maxOutputTokens: MINIMAX_DEFAULT_MAX_OUTPUT_TOKENS,
      reasoningDialect: 'generic',
      supportsPromptCache: true,
    };
  }
  if (normalized.includes('glm')) {
    return {
      family: 'glm',
      contextWindow: DEFAULT_CONTEXT_WINDOW_TOKENS,
      maxOutputTokens: GLM_DEFAULT_MAX_OUTPUT_TOKENS,
      reasoningDialect: 'glm',
      supportsPromptCache: true,
    };
  }
  if (normalized.includes('claude')) {
    return {
      family: 'claude',
      contextWindow: DEFAULT_CONTEXT_WINDOW_TOKENS,
      maxOutputTokens: CLAUDE_DEFAULT_MAX_OUTPUT_TOKENS,
      reasoningDialect: 'generic',
      supportsPromptCache: true,
    };
  }
  if (/(?:^|[-_/])(?:gpt-5|o1|o3|o4)(?:$|[-_/.])/.test(normalized) || normalized.includes('gpt-5')) {
    return {
      family: 'openai',
      contextWindow: DEFAULT_CONTEXT_WINDOW_TOKENS,
      maxOutputTokens: OPENAI_DEFAULT_MAX_OUTPUT_TOKENS,
      reasoningDialect: 'generic',
      supportsPromptCache: true,
    };
  }
  if (normalized.includes('gemini')) {
    return {
      family: 'gemini',
      contextWindow: DEFAULT_CONTEXT_WINDOW_TOKENS,
      maxOutputTokens: GEMINI_DEFAULT_MAX_OUTPUT_TOKENS,
      reasoningDialect: 'generic',
      supportsPromptCache: true,
    };
  }
  if (normalized.includes('qwen')) {
    return {
      family: 'qwen',
      contextWindow: DEFAULT_CONTEXT_WINDOW_TOKENS,
      maxOutputTokens: QWEN_DEFAULT_MAX_OUTPUT_TOKENS,
      reasoningDialect: 'generic',
      supportsPromptCache: true,
    };
  }
  return {
    family: 'default',
    contextWindow: DEFAULT_CONTEXT_WINDOW_TOKENS,
    maxOutputTokens: DEFAULT_MAX_OUTPUT_TOKENS,
    reasoningDialect: 'generic',
    supportsPromptCache: false,
  };
}

/** Case-insensitive preset lookup by wire model ID. */
export function findMatchingPresetCaseInsensitive<T extends { id: string; model: string }>(
  presets: readonly T[],
  model: string | undefined,
): T | null {
  const normalized = (model ?? '').trim().toLowerCase();
  if (!normalized) return null;
  return presets.find(preset => preset.model.trim().toLowerCase() === normalized) ?? null;
}

export interface ResolvedProfileCapabilities {
  contextWindow: number;
  maxOutputTokens: number;
  contextWindowDefaulted: boolean;
  maxOutputDefaulted: boolean;
  defaults: ModelDefaultCapabilities;
}

/**
 * Fill ONLY `undefined` capability fields from the model's defaults.
 * Any explicitly supplied value (including 0 / negative / NaN) is returned
 * unchanged so strict validation gates still reject malformed configs.
 */
export function resolveProfileCapabilitiesWithDefaults(profile: {
  model?: string;
  capabilities?: { contextWindow?: number; maxOutputTokens?: number };
}): ResolvedProfileCapabilities {
  const defaults = resolveDefaultCapabilitiesForModel(profile.model);
  const rawContext = profile.capabilities?.contextWindow;
  const rawMaxOutput = profile.capabilities?.maxOutputTokens;
  const contextWindowDefaulted = rawContext === undefined;
  const maxOutputDefaulted = rawMaxOutput === undefined;
  return {
    contextWindow: contextWindowDefaulted ? defaults.contextWindow : rawContext,
    maxOutputTokens: maxOutputDefaulted ? defaults.maxOutputTokens : rawMaxOutput,
    contextWindowDefaulted,
    maxOutputDefaulted,
    defaults,
  };
}
