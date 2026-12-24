/**
 * useProfileForm — the shared model-endpoint form state for the settings tab
 * and the first-run screen.
 *
 * Resident build (plan P5): adds the 1M preset selector. Choosing a preset
 * pre-fills the model name and stores its capabilities. Reasoning tier is
 * selected explicitly, while the v1 profile key and Keychain-only secret
 * handling remain stable (the key is never echoed back after saving).
 *
 * Real-device P0-3: adds a "测试连接" action that runs the production
 * OpenAI-compatible pipeline with the CURRENT form values (an unsaved API
 * key stays in memory for the probe only), so users can verify
 * endpoint/key/model/reasoning compatibility before saving.
 */
import { useEffect, useState } from 'react';
import { inspectApiProfiles, MODEL_PRESETS, saveConfiguredApiProfile, selectApiProfile } from '../../../profileStore';
import { normalizeReasoningTier, type ApiProfile, type ReasoningTier } from '../../../../../src/application/llm/types';
import {
  findMatchingPresetCaseInsensitive,
  resolveDefaultCapabilitiesForModel,
} from '../../../../../src/application/llm/modelCapabilityDefaults';
import { KeychainSecretStore } from '../../../secureKeyStore';
import { FetchHttpTransport } from '../../../fetchTransport';
import { probeConnection, type ConnectionProbeResult } from '../../../connectionProbe';
import { useAppSession } from '../../state/AppSessionContext';

export interface ProfileFormState {
  savedProfiles: ApiProfile[];
  selectedId: string | null;
  activeId: string | null;
  name: string;
  setName: (value: string) => void;
  selectSaved: (id: string) => void;
  addProfile: () => void;
  endpoint: string;
  model: string;
  apiKey: string;
  presetId: string | null;
  reasoningTier: ReasoningTier;
  contextWindowTokens: string;
  maxOutputTokens: string;
  reasoningParameterSupport: 'automatic' | 'unsupported';
  busy: boolean;
  error: string | null;
  notice: string | null;
  probeBusy: boolean;
  probeResult: ConnectionProbeResult | null;
  setEndpoint: (value: string) => void;
  setModel: (value: string) => void;
  setApiKey: (value: string) => void;
  setReasoningTier: (value: ReasoningTier) => void;
  setContextWindowTokens: (value: string) => void;
  setMaxOutputTokens: (value: string) => void;
  setReasoningParameterSupport: (value: 'automatic' | 'unsupported') => void;
  choosePreset: (presetId: string) => void;
  clearPreset: () => void;
  /** A stored collection that could not be read completely; replacing it needs the player's decision. */
  damaged: { intact: number; unreadable: number; unreadableText: boolean } | null;
  /** True after a save was refused because the stored collection is damaged. */
  recoverPending: boolean;
  submit: (onSaved: () => void) => void;
  confirmRecovery: (onSaved: () => void) => void;
  cancelRecovery: () => void;
  testConnection: () => void;
}

export function useProfileForm(): ProfileFormState {
  const { profile, setProfile } = useAppSession();
  const [savedProfiles, setSavedProfiles] = useState<ApiProfile[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(profile?.id ?? null);
  const [name, setName] = useState(profile?.name ?? '');
  const [endpoint, setEndpoint] = useState(profile?.endpoint ?? '');
  const [model, setModel] = useState(profile?.model ?? '');
  const [apiKey, setApiKey] = useState('');
  const initialDefaults = resolveDefaultCapabilitiesForModel(profile?.model);
  const [reasoningTier, setReasoningTier] = useState<ReasoningTier>(
    normalizeReasoningTier(profile?.reasoningTier ?? profile?.reasoningEffort),
  );
  const [contextWindowTokens, setContextWindowTokensState] = useState(
    (profile?.capabilities?.contextWindow ?? initialDefaults.contextWindow).toString(),
  );
  const [maxOutputTokens, setMaxOutputTokensState] = useState(
    (profile?.capabilities?.maxOutputTokens ?? initialDefaults.maxOutputTokens).toString(),
  );
  const [manualCapabilities, setManualCapabilities] = useState(false);
  const [reasoningParameterSupport, setReasoningParameterSupport] = useState<'automatic' | 'unsupported'>(
    profile?.reasoningDialect === 'unsupported' ? 'unsupported' : 'automatic',
  );
  const [presetId, setPresetId] = useState<string | null>(
    findMatchingPresetCaseInsensitive(MODEL_PRESETS, profile?.model)?.id ?? null,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [probeBusy, setProbeBusy] = useState(false);
  const [probeResult, setProbeResult] = useState<ConnectionProbeResult | null>(null);
  const [damaged, setDamaged] = useState<ProfileFormState['damaged']>(null);
  const [recoverPending, setRecoverPending] = useState(false);

  useEffect(() => {
    let cancelled = false;
    inspectApiProfiles().then(status => {
      if (cancelled) return;
      setSavedProfiles(status.profiles);
      setDamaged(status.damaged);
    }).catch(e => { if (!cancelled) setError(e instanceof Error ? e.message : String(e)); });
    return () => { cancelled = true; };
  }, [profile]);

  function setContextWindowTokens(value: string): void {
    setContextWindowTokensState(value);
    setManualCapabilities(Boolean(value.trim() || maxOutputTokens.trim()));
  }

  function setMaxOutputTokens(value: string): void {
    setMaxOutputTokensState(value);
    setManualCapabilities(Boolean(contextWindowTokens.trim() || value.trim()));
  }

  function fillProfile(saved: ApiProfile | null): void {
    const defaults = resolveDefaultCapabilitiesForModel(saved?.model);
    setSelectedId(saved?.id ?? null);
    setName(saved?.name ?? '');
    setEndpoint(saved?.endpoint ?? '');
    setModel(saved?.model ?? '');
    setApiKey('');
    setReasoningTier(normalizeReasoningTier(saved?.reasoningTier));
    setContextWindowTokensState((saved?.capabilities.contextWindow ?? defaults.contextWindow).toString());
    setMaxOutputTokensState((saved?.capabilities.maxOutputTokens ?? defaults.maxOutputTokens).toString());
    setManualCapabilities(false);
    setReasoningParameterSupport(saved?.reasoningDialect === 'unsupported' ? 'unsupported' : 'automatic');
    const matchedPreset = findMatchingPresetCaseInsensitive(MODEL_PRESETS, saved?.model);
    setPresetId(matchedPreset && matchedPreset.profile.capabilities.contextWindow === saved?.capabilities.contextWindow
      ? matchedPreset.id
      : null);
    setProbeResult(null);
    setError(null);
    setNotice(null);
  }

  function selectSaved(id: string): void {
    if (busy || probeBusy) return;
    setBusy(true);
    void selectApiProfile(id).then(saved => {
      fillProfile(saved);
      setProfile(saved);
      setNotice(`已切换到「${saved.name}」，密钥和参数已复用。`);
    }).catch(e => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setBusy(false));
  }

  function addProfile(): void {
    if (!busy && !probeBusy) fillProfile(null);
  }

  function choosePreset(id: string): void {
    const preset = MODEL_PRESETS.find(item => item.id === id);
    if (!preset) return;
    const defaults = resolveDefaultCapabilitiesForModel(preset.model);
    setPresetId(preset.id);
    setModel(preset.model);
    setContextWindowTokensState((preset.profile.capabilities.contextWindow ?? defaults.contextWindow).toString());
    setMaxOutputTokensState((preset.profile.capabilities.maxOutputTokens ?? defaults.maxOutputTokens).toString());
    setManualCapabilities(false);
  }

  function clearPreset(): void {
    const defaults = resolveDefaultCapabilitiesForModel(model);
    setPresetId(null);
    if (!manualCapabilities) {
      setContextWindowTokensState(defaults.contextWindow.toString());
      setMaxOutputTokensState(defaults.maxOutputTokens.toString());
    }
  }

  function updateModel(value: string): void {
    setModel(value);
    const matched = findMatchingPresetCaseInsensitive(MODEL_PRESETS, value);
    if (matched) {
      setPresetId(matched.id);
      if (!manualCapabilities) {
        const defaults = resolveDefaultCapabilitiesForModel(matched.model);
        setContextWindowTokensState((matched.profile.capabilities.contextWindow ?? defaults.contextWindow).toString());
        setMaxOutputTokensState((matched.profile.capabilities.maxOutputTokens ?? defaults.maxOutputTokens).toString());
      }
      return;
    }
    setPresetId(null);
    if (!manualCapabilities) {
      const defaults = resolveDefaultCapabilitiesForModel(value);
      setContextWindowTokensState(defaults.contextWindow.toString());
      setMaxOutputTokensState(defaults.maxOutputTokens.toString());
    }
  }

  function parseOptionalPositiveInteger(value: string, label: string): number | undefined {
    const trimmed = value.trim();
    if (!trimmed) return undefined;
    const parsed = Number(trimmed);
    if (!Number.isSafeInteger(parsed) || parsed < 1) {
      throw new Error(`${label}必须是大于 0 的整数，留空将使用模型默认值。`);
    }
    return parsed;
  }

  /** A damaged stored collection is never replaced as a side effect of saving. */
  const damagedFailure = (e: unknown): boolean =>
    e instanceof Error && e.name === 'ProfileStoreError' && (e as { kind?: string }).kind === 'damaged';

  function runSave(onSaved: () => void, recoverDamaged: boolean) {
    setBusy(true);
    setError(null);
    setNotice(null);
    void (async () => {
      try {
        const saved = await saveConfiguredApiProfile({
          id: selectedId,
          name,
          endpoint,
          model,
          presetId: presetId ?? undefined,
          reasoningTier,
          contextWindowTokens: parseOptionalPositiveInteger(contextWindowTokens, '上下文窗口'),
          maxOutputTokens: parseOptionalPositiveInteger(maxOutputTokens, '最大输出 Token'),
          reasoningDialect: reasoningParameterSupport === 'unsupported' ? 'unsupported' : undefined,
          ...(recoverDamaged ? { recoverDamaged: true } : {}),
        }, apiKey, new KeychainSecretStore());
        setApiKey('');
        setSelectedId(saved.id);
        setName(saved.name);
        setProfile(saved);
        setDamaged(null);
        setRecoverPending(false);
        setNotice('已保存。密钥只存放在系统 Keychain 中。');
        onSaved();
      } catch (e) {
        if (damagedFailure(e)) {
          // Nothing was written. Explain what a replacement means and wait for the decision.
          const status = await inspectApiProfiles().catch(() => null);
          setDamaged(status?.damaged ?? { intact: 0, unreadable: 0, unreadableText: true });
          setRecoverPending(true);
          return;
        }
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setBusy(false);
      }
    })();
  }

  function submit(onSaved: () => void) {
    runSave(onSaved, false);
  }

  function confirmRecovery(onSaved: () => void) {
    runSave(onSaved, true);
  }

  function cancelRecovery() {
    setRecoverPending(false);
  }

  /**
   * Verifies the CURRENT form values with one real chat-completions request.
   * An unsaved API key is used from memory only; when the field is empty the
   * already-saved Keychain key is tried. The key never reaches the result,
   * storage or logs.
   */
  function testConnection() {
    if (probeBusy) return;
    setProbeBusy(true);
    setProbeResult(null);
    void (async () => {
      try {
        const preset = MODEL_PRESETS.find(item => item.id === presetId) ?? null;
        const result = await probeConnection({
          endpoint,
          model,
          reasoningTier,
          reasoningDialect: reasoningParameterSupport === 'unsupported'
            ? 'unsupported'
            : preset?.profile.reasoningDialect,
          apiKey: apiKey.trim() || null,
          keyRef: savedProfiles.find(item => item.id === selectedId)?.keyRef
            ?? (selectedId === profile?.id ? profile?.keyRef : undefined)
            ?? 'llm.unsaved',
          secretStore: new KeychainSecretStore(),
          transport: new FetchHttpTransport(),
        });
        setProbeResult(result);
      } catch (e) {
        // The probe classifies its own failures; a throw here means local
        // wiring broke - still surfaced honestly, still secret-free.
        setProbeResult({
          ok: false,
          outcome: 'network_error',
          message: e instanceof Error ? e.message : String(e),
          model: model.trim(),
          reasoningTier,
          durationMs: null,
        });
      } finally {
        setProbeBusy(false);
      }
    })();
  }

  return {
    savedProfiles, selectedId, activeId: profile?.id ?? null, name, setName, selectSaved, addProfile,
    endpoint, model, apiKey, presetId, reasoningTier, contextWindowTokens, maxOutputTokens,
    reasoningParameterSupport, busy, error, notice, probeBusy, probeResult, damaged, recoverPending,
    setEndpoint, setModel: updateModel, setApiKey, setReasoningTier, setContextWindowTokens,
    setMaxOutputTokens, setReasoningParameterSupport, choosePreset, clearPreset, submit, confirmRecovery, cancelRecovery, testConnection,
  };
}
