const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

function loadProfileStore(storage) {
  const filename = path.resolve(__dirname, '../mobile/src/profileStore.ts');
  const source = fs.readFileSync(filename, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      esModuleInterop: true,
    },
  }).outputText;
  const profileModule = new Module(filename, module);
  profileModule.filename = filename;
  profileModule.paths = Module._nodeModulePaths(path.dirname(filename));
  const nativeRequire = profileModule.require.bind(profileModule);
  profileModule.require = request => {
    if (request === '@react-native-async-storage/async-storage') {
      return { __esModule: true, default: storage };
    }
    if (request.endsWith('/application/llm/profileMigration')) {
      return require('../dist/application/llm/profileMigration');
    }
    if (request.endsWith('/application/llm/modelCapabilityDefaults')) {
      return require('../dist/application/llm/modelCapabilityDefaults');
    }
    return nativeRequire(request);
  };
  profileModule._compile(compiled, filename);
  return profileModule.exports;
}

function memoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    async getItem(key) { return data.get(key) ?? null; },
    async setItem(key, value) { data.set(key, value); },
  };
}

test('GLM streaming preset respects an explicit endpoint output ceiling and preserves the existing credential reference', async () => {
  const storage = memoryStorage(); const api = loadProfileStore(storage);
  const original = await api.saveApiProfile({ endpoint: 'https://example.invalid/v1', model: 'custom-model', reasoningTier: 'high',
    contextWindowTokens: 1048576, maxOutputTokens: 32768 });
  const updated = await api.saveApiProfile({ id: original.id, endpoint: original.endpoint, model: 'glm-5.3-flash',
    presetId: 'glm-5.3-flash', reasoningTier: 'high', contextWindowTokens: 1048576, maxOutputTokens: 32768 });
  assert.equal(updated.capabilities.supportsStreaming, true);
  assert.equal(updated.capabilities.maxOutputTokens, 32768);
  assert.equal(updated.capabilities.contextWindow, 1048576);
  assert.equal(updated.keyRef, original.keyRef);
  assert.equal((await api.loadApiProfile()).capabilities.maxOutputTokens, 32768);
});

test('DeepSeek preset maps the official display name to the documented wire ID and capabilities', () => {
  const { presetById } = loadProfileStore(memoryStorage());
  const preset = presetById('deepseek-v4.1-flash');
  assert.equal(preset.label, 'DeepSeek V4.1 Flash（1M）');
  assert.equal(preset.model, 'deepseek-flash');
  assert.equal(preset.profile.capabilities.contextWindow, 1_048_576);
  assert.equal(preset.profile.capabilities.maxOutputTokens, 393_216);
  assert.equal(preset.profile.reasoningTier, 'low');
  assert.equal(preset.profile.reasoningDialect, 'deepseek');
});

for (const tier of ['low', 'high', 'max']) {
  test(`DeepSeek preset sends ${tier} with thinking enabled and the exact kernel wire budget (unit transport)`, async () => {
    const { presetById, saveApiProfile } = loadProfileStore(memoryStorage());
    const preset = presetById('deepseek-v4.1-flash');
    const profile = await saveApiProfile({
      endpoint: 'https://example.invalid/v1', model: preset.model,
      presetId: preset.id, reasoningTier: tier,
    });
    assert.equal(profile.name, preset.label);
    assert.equal(profile.reasoningTier, tier);
    assert.equal(profile.reasoningDialect, 'deepseek');
    const { resolveModelCapabilities } = require('../dist/application/llm/capabilityResolver');
    const { planLlmRequest, DEFAULT_OUTPUT_DEMANDS } = require('../dist/application/llm/requestBudgetKernel');
    const { OpenAICompatibleProvider } = require('../dist/application/llm/openAICompatible');
    const { MemorySecretStore } = require('../dist/application/llm/memorySecretStore');
    const plan = planLlmRequest({
      capabilities: resolveModelCapabilities({
        declared: {
          contextWindowTokens: profile.capabilities.contextWindow,
          maxOutputTokens: profile.capabilities.maxOutputTokens,
        }, reasoningMode: 'always_on',
      }),
      requestKind: 'planner', estimatedMandatoryInputTokens: 0,
      businessOutputDemand: DEFAULT_OUTPUT_DEMANDS.planner,
      reasoningPolicy: { tier, providerDialect: profile.reasoningDialect, model: profile.model },
    });
    const secrets = new MemorySecretStore();
    await secrets.set(profile.keyRef, 'unit-test-key');
    const bodies = [];
    const provider = new OpenAICompatibleProvider(profile, secrets, {
      async post(request) {
        bodies.push(JSON.parse(request.body));
        return { status: 200, body: JSON.stringify({ choices: [{ message: { content: 'ok' } }] }) };
      },
    });
    await provider.complete({
      role: 'Planner', system: 'unit fixture', user: 'unit fixture',
      maxOutputTokens: plan.wireOutputTokens, maxPhysicalRequests: 1,
      reasoningTier: plan.reasoningPolicy.tier,
    });
    assert.equal(bodies.length, 1);
    assert.equal(bodies[0].model, 'deepseek-flash');
    assert.deepEqual(bodies[0].thinking, { type: 'enabled' });
    assert.equal(bodies[0].reasoning_effort, tier);
    assert.equal(plan.reasoningPolicy.effectiveTier, tier);
    assert.equal(bodies[0].max_tokens, plan.wireOutputTokens);
    assert.equal(Object.hasOwn(bodies[0].thinking, 'budget_tokens'), false);
  });
}

test('new custom profiles require an explicit tier and default to 1M context plus model-matched maxOutputTokens', async () => {
  const storage = memoryStorage();
  const { saveApiProfile } = loadProfileStore(storage);
  const profile = await saveApiProfile({
    endpoint: 'https://example.invalid/v1',
    model: 'custom-model',
    reasoningTier: 'max',
  });
  assert.equal(profile.reasoningTier, 'max');
  assert.equal(Object.hasOwn(profile, 'reasoningEffort'), false);
  assert.equal(profile.capabilities.contextWindow, 1_048_576);
  assert.equal(profile.capabilities.maxOutputTokens, 65_536);
  // A new record never takes the legacy default slot: another connection may still own it.
  assert.notEqual(profile.keyRef, 'llm.default');
  assert.equal(profile.keyRef, `llm.${profile.id}`);

  const saved = JSON.parse(storage.data.get('shineword.api.profile.v1'));
  assert.equal(saved.reasoningTier, 'max');
  assert.equal(Object.hasOwn(saved, 'reasoningEffort'), false);
  assert.equal(saved.capabilities.contextWindow, 1_048_576);
  assert.equal(saved.capabilities.maxOutputTokens, 65_536);

  // DeepSeek custom/case-variant wire IDs inherit 1M context and 384K output automatically.
  const deepseekCustom = await saveApiProfile({
    id: null,
    endpoint: 'https://api.minimaxi.com/v1',
    model: 'DeepSeek-Flash',
    reasoningTier: 'low',
  });
  assert.equal(deepseekCustom.capabilities.contextWindow, 1_048_576);
  assert.equal(deepseekCustom.capabilities.maxOutputTokens, 393_216);
  assert.equal(deepseekCustom.reasoningDialect, 'deepseek');
});

test('preset save keeps preset capabilities but the explicit user tier wins', async () => {
  const storage = memoryStorage();
  const { saveApiProfile } = loadProfileStore(storage);
  const profile = await saveApiProfile({
    endpoint: 'https://example.invalid/v1',
    model: 'glm-5.3-flash',
    presetId: 'glm-5.3-flash',
    reasoningTier: 'high',
  });
  assert.equal(profile.reasoningTier, 'high');
  assert.equal(profile.capabilities.contextWindow, 1_048_576);
  assert.equal(profile.capabilities.maxOutputTokens, 131_072);
});

test('legacy profile load persists low migration under the same key and preserves keyRef', async () => {
  const storage = memoryStorage({
    'shineword.api.profile.v1': JSON.stringify({
      id: 'default', name: 'Legacy', endpoint: 'https://example.invalid/v1',
      model: 'custom-model', keyRef: 'llm.default',
      capabilities: { supportsJson: true, supportsStreaming: false, reportsUsage: true },
      reasoningEffort: 'off',
    }),
  });
  const { loadApiProfile } = loadProfileStore(storage);
  const profile = await loadApiProfile();
  assert.equal(profile.reasoningTier, 'low');
  assert.equal(profile.keyRef, 'llm.default');
  assert.equal(JSON.parse(storage.data.get('shineword.api.profile.v1')).reasoningTier, 'low');
});

test('save rejects a legacy or unknown tier instead of persisting it', async () => {
  const { saveApiProfile } = loadProfileStore(memoryStorage());
  await assert.rejects(saveApiProfile({
    endpoint: 'https://example.invalid/v1',
    model: 'custom-model',
    reasoningTier: 'off',
  }), /supported reasoning tier/);
});

const configuredInput = {
  endpoint: 'https://example.invalid/v1', model: 'glm-5.3-flash',
  presetId: 'glm-5.3-flash', reasoningTier: 'low',
};

test('multiple API records retain independent keys and survive switching/restart', async () => {
  const storage = memoryStorage();
  const secretValues = new Map();
  const secrets = { async set(ref, value) { secretValues.set(ref, value); }, async get(ref) { return secretValues.get(ref); } };
  const api = loadProfileStore(storage);
  const primary = await api.saveConfiguredApiProfile({ ...configuredInput, name: 'Primary' }, 'primary-secret', secrets);
  const backup = await api.saveConfiguredApiProfile({ ...configuredInput, endpoint: 'https://backup.invalid/v1', name: 'Backup' }, 'backup-secret', secrets);
  assert.notEqual(primary.id, backup.id);
  assert.notEqual(primary.keyRef, backup.keyRef);
  assert.equal((await api.listApiProfiles()).length, 2);
  await api.selectApiProfile(primary.id);
  const restarted = loadProfileStore(storage);
  assert.equal((await restarted.loadApiProfile()).id, primary.id);
  assert.equal(secretValues.get(primary.keyRef), 'primary-secret');
  assert.equal(secretValues.get(backup.keyRef), 'backup-secret');
  const edited = await restarted.saveConfiguredApiProfile({ ...configuredInput, id: backup.id,
    endpoint: backup.endpoint, name: 'Backup renamed', reasoningTier: 'max' }, '', secrets);
  assert.equal(edited.keyRef, backup.keyRef);
  assert.equal((await restarted.listApiProfiles()).length, 2);
  assert.equal((await restarted.loadApiProfile()).id, backup.id);
  assert.equal(JSON.stringify([...storage.data.values()]).includes('secret'), false);
});

test('adding an API without its own key cannot silently reuse another record credential', async () => {
  const storage = memoryStorage();
  const values = new Map();
  const secrets = { async set(ref, value) { values.set(ref, value); }, async get(ref) { return values.get(ref); } };
  const api = loadProfileStore(storage);
  const primary = await api.saveConfiguredApiProfile(configuredInput, 'primary-key', secrets);
  await assert.rejects(api.saveConfiguredApiProfile({ ...configuredInput, endpoint: 'https://backup.invalid/v1' }, '', secrets), /请输入 API Key/);
  assert.equal((await api.listApiProfiles()).length, 1);
  assert.equal((await api.loadApiProfile()).id, primary.id);
});

test('explicitly adding the same endpoint and model keeps separate accounts and credentials', async () => {
  const storage = memoryStorage();
  const values = new Map();
  const secrets = { async set(ref, value) { values.set(ref, value); }, async get(ref) { return values.get(ref); } };
  const api = loadProfileStore(storage);
  const primary = await api.saveConfiguredApiProfile({ ...configuredInput, id: null, name: 'Account A' }, 'account-a', secrets);
  await assert.rejects(api.saveConfiguredApiProfile({ ...configuredInput, id: null, name: 'Account B' }, '', secrets), /请输入 API Key/);
  const backup = await api.saveConfiguredApiProfile({ ...configuredInput, id: null, name: 'Account B' }, 'account-b', secrets);
  assert.notEqual(primary.id, backup.id);
  assert.notEqual(primary.keyRef, backup.keyRef);
  assert.equal(values.get(primary.keyRef), 'account-a');
  assert.equal(values.get(backup.keyRef), 'account-b');
  assert.equal((await api.listApiProfiles()).length, 2);
  await api.selectApiProfile(primary.id);
  assert.equal((await api.loadApiProfile()).name, 'Account A');
});

test('first-run missing key does not publish a profile that bypasses setup after restart', async () => {
  const storage = memoryStorage();
  const { saveConfiguredApiProfile, loadApiProfile } = loadProfileStore(storage);
  await assert.rejects(saveConfiguredApiProfile(configuredInput, '', {
    async get() { return null; }, async set() { assert.fail('must not write a blank key'); },
  }), /请输入 API Key/);
  assert.equal(await loadApiProfile(), null);
});

test('Keychain failure preserves the previous profile and validation does not rotate its key', async () => {
  const storage = memoryStorage();
  const { saveApiProfile, saveConfiguredApiProfile, loadApiProfile } = loadProfileStore(storage);
  const previous = await saveApiProfile({ ...configuredInput, endpoint: 'https://old.invalid/v1' });
  await assert.rejects(saveConfiguredApiProfile(configuredInput, 'private-key', {
    async set() { throw new Error('Keychain unavailable'); },
  }), /Keychain unavailable/);
  assert.deepEqual(await loadApiProfile(), previous);
  await assert.rejects(saveConfiguredApiProfile({ ...configuredInput, endpoint: '' }, 'private-key', {
    async set() { assert.fail('invalid profile must not rotate the credential'); },
  }), /Endpoint and model/);
  assert.deepEqual(await loadApiProfile(), previous);
});

test('configured save writes only keyRef to ordinary storage and allows saved key reuse', async () => {
  const storage = memoryStorage();
  const { saveConfiguredApiProfile } = loadProfileStore(storage);
  let secret = null;
  let ref = null;
  const secrets = {
    async set(next, value) { ref = next; secret = value; },
    async get(next) { assert.equal(next, ref); return secret; },
  };
  await saveConfiguredApiProfile(configuredInput, ' private-key ', secrets);
  assert.equal(secret, 'private-key');
  assert.notEqual(ref, 'llm.default');
  assert.equal(storage.data.get('shineword.api.profile.v1').includes('private-key'), false);
  // Editing the same connection may reuse its own credential; nothing else may.
  const profile = await saveConfiguredApiProfile({ ...configuredInput, reasoningTier: 'max' }, '', secrets);
  assert.equal(profile.reasoningTier, 'max');
  assert.equal(profile.keyRef, ref);
});

test('corrupted stored profile still fails on read but allows explicit fresh save recovery', async () => {
  const storage = memoryStorage({
    'shineword.api.profiles.v2': JSON.stringify({ activeId: 'broken', profiles: [{ id: 'broken' }] }),
  });
  const values = new Map();
  const secrets = {
    async set(ref, value) { values.set(ref, value); },
    async get(ref) { return values.get(ref); },
  };
  const { loadApiProfile, saveConfiguredApiProfile } = loadProfileStore(storage);
  const storedBefore = storage.data.get('shineword.api.profiles.v2');
  await assert.rejects(loadApiProfile(), /Stored API profile is invalid/);
  // Replacing a damaged collection is a decision, not a side effect: an unconfirmed
  // save writes nothing at all — no record, no credential, no backup.
  await assert.rejects(saveConfiguredApiProfile(
    { ...configuredInput, id: null, name: 'Recovered' },
    'fresh-key',
    secrets,
  ), /这次没有改动任何配置/);
  assert.equal(storage.data.get('shineword.api.profiles.v2'), storedBefore);
  assert.equal(values.size, 0);
  const saved = await saveConfiguredApiProfile(
    { ...configuredInput, id: null, name: 'Recovered', recoverDamaged: true },
    'fresh-key',
    secrets,
  );
  assert.equal(saved.name, 'Recovered');
  assert.equal(values.get(saved.keyRef), 'fresh-key');
  assert.equal((await loadApiProfile()).id, saved.id);
  // The unreadable text stays recoverable after the replacement.
  const api = loadProfileStore(storage);
  assert.equal(await api.loadDamagedBackup(), storedBefore);
});

const memorySecrets = () => {
  const values = new Map();
  return {
    values,
    async set(ref, value) { values.set(ref, value); },
    async get(ref) { return values.get(ref) ?? null; },
    async delete(ref) { values.delete(ref); },
  };
};

test('U01 a transient read failure never becomes an empty-collection write', async () => {
  const storage = memoryStorage();
  const secrets = memorySecrets();
  const api = loadProfileStore(storage);
  const one = await api.saveConfiguredApiProfile({ ...configuredInput, id: null, name: 'one', endpoint: 'https://one.invalid/v1' }, 'key-one', secrets);
  const two = await api.saveConfiguredApiProfile({ ...configuredInput, id: null, name: 'two', endpoint: 'https://two.invalid/v1' }, 'key-two', secrets);
  const before = storage.data.get('shineword.api.profiles.v2');
  const get = storage.getItem;
  let failNext = true;
  storage.getItem = async key => { if (failNext) { failNext = false; throw new Error('injected read fault'); } return get(key); };
  for (const [key, recoverDamaged] of [['key-three', false], ['', false], ['key-three', true]]) {
    failNext = true;
    await assert.rejects(api.saveConfiguredApiProfile(
      { ...configuredInput, id: null, name: 'three', endpoint: 'https://three.invalid/v1', recoverDamaged },
      key,
      secrets,
    ), /这次没有改动任何配置/);
  }
  failNext = false;
  assert.equal(storage.data.get('shineword.api.profiles.v2'), before);
  assert.deepEqual((await api.listApiProfiles()).map(profile => profile.name).sort(), ['one', 'two']);
  assert.equal(secrets.values.get(one.keyRef), 'key-one');
  assert.equal(secrets.values.get(two.keyRef), 'key-two');
  assert.equal(secrets.values.size, 2);
});

test('U01 a damaged record keeps every intact profile and never lends its credential slot', async () => {
  const storage = memoryStorage();
  const secrets = memorySecrets();
  const api = loadProfileStore(storage);
  const one = await api.saveConfiguredApiProfile({ ...configuredInput, id: null, name: 'one', endpoint: 'https://one.invalid/v1' }, 'key-one', secrets);
  const two = await api.saveConfiguredApiProfile({ ...configuredInput, id: null, name: 'two', endpoint: 'https://two.invalid/v1' }, 'key-two', secrets);
  const collection = JSON.parse(storage.data.get('shineword.api.profiles.v2'));
  collection.profiles.push({ id: 'synthetic-malformed' });
  const damagedRaw = JSON.stringify(collection);
  storage.data.set('shineword.api.profiles.v2', damagedRaw);

  await assert.rejects(api.listApiProfiles(), /Stored API profile is invalid/);
  const status = await api.inspectApiProfiles();
  assert.equal(status.profiles.length, 2);
  assert.deepEqual(status.damaged, { intact: 2, unreadable: 1, unreadableText: false });

  await assert.rejects(api.saveConfiguredApiProfile(
    { ...configuredInput, id: null, name: 'three', endpoint: 'https://three.invalid/v1' },
    'key-three',
    secrets,
  ), /这次没有改动任何配置/);
  assert.equal(storage.data.get('shineword.api.profiles.v2'), damagedRaw);
  assert.equal(secrets.values.size, 2);

  const three = await api.saveConfiguredApiProfile(
    { ...configuredInput, id: null, name: 'three', endpoint: 'https://three.invalid/v1', recoverDamaged: true },
    'key-three',
    secrets,
  );
  assert.deepEqual((await api.listApiProfiles()).map(profile => profile.name).sort(), ['one', 'three', 'two']);
  assert.equal(await api.loadDamagedBackup(), damagedRaw);
  assert.notEqual(three.keyRef, one.keyRef);
  assert.notEqual(three.keyRef, two.keyRef);
  assert.notEqual(three.keyRef, 'llm.synthetic-malformed');
  assert.notEqual(three.keyRef, 'llm.default');
  assert.equal(secrets.values.get(one.keyRef), 'key-one');
  assert.equal(secrets.values.get(two.keyRef), 'key-two');
  assert.equal(secrets.values.get(three.keyRef), 'key-three');
  assert.equal((await api.loadApiProfile()).id, three.id);
});

test('U01 unreadable stored text is refused, then backed up before an explicit replacement', async () => {
  const broken = '{"activeId": "x", "profiles": [';
  const storage = memoryStorage({ 'shineword.api.profiles.v2': broken });
  const secrets = memorySecrets();
  const api = loadProfileStore(storage);
  await assert.rejects(api.loadApiProfile(), /Stored API profile is invalid/);
  await assert.rejects(api.saveConfiguredApiProfile({ ...configuredInput, id: null, name: 'fresh' }, 'key', secrets), /这次没有改动任何配置/);
  assert.equal(storage.data.get('shineword.api.profiles.v2'), broken);
  assert.equal(secrets.values.size, 0);
  const saved = await api.saveConfiguredApiProfile({ ...configuredInput, id: null, name: 'fresh', recoverDamaged: true }, 'key', secrets);
  assert.equal((await api.listApiProfiles()).length, 1);
  assert.equal(await api.loadDamagedBackup(), broken);
  assert.notEqual(saved.keyRef, 'llm.default');
});

test('U01 a new endpoint never borrows or overwrites another credential slot', async () => {
  const storage = memoryStorage();
  const secrets = memorySecrets();
  secrets.values.set('llm.default', 'orphan-secret');
  const api = loadProfileStore(storage);
  const first = await api.saveConfiguredApiProfile({ ...configuredInput, id: null, name: 'first' }, 'key-first', secrets);
  assert.notEqual(first.keyRef, 'llm.default');
  assert.equal(first.id === 'default', false);
  await assert.rejects(api.saveConfiguredApiProfile(
    { ...configuredInput, id: null, name: 'second', endpoint: 'https://second.invalid/v1' }, '', secrets,
  ), /请输入 API Key/);
  const second = await api.saveConfiguredApiProfile(
    { ...configuredInput, id: null, name: 'second', endpoint: 'https://second.invalid/v1' }, 'key-second', secrets,
  );
  assert.notEqual(second.keyRef, first.keyRef);
  assert.equal(secrets.values.get('llm.default'), 'orphan-secret');
  assert.equal(secrets.values.get(first.keyRef), 'key-first');
  assert.equal(secrets.values.get(second.keyRef), 'key-second');
  assert.equal(secrets.values.size, 3);
});

test('U01 a failed publish leaves no rotated or orphaned credential', async () => {
  const storage = memoryStorage();
  const secrets = memorySecrets();
  const api = loadProfileStore(storage);
  const first = await api.saveConfiguredApiProfile({ ...configuredInput, id: null, name: 'first' }, 'key-first', secrets);
  const before = storage.data.get('shineword.api.profiles.v2');
  const write = storage.setItem;
  storage.setItem = async (key, value) => {
    if (key === 'shineword.api.profiles.v2') throw new Error('injected write fault');
    return write(key, value);
  };
  await assert.rejects(api.saveConfiguredApiProfile(
    { ...configuredInput, id: null, name: 'second', endpoint: 'https://second.invalid/v1' }, 'key-second', secrets,
  ), /原有配置没有被改动/);
  assert.equal(secrets.values.size, 1);
  assert.equal(storage.data.get('shineword.api.profiles.v2'), before);
  await assert.rejects(api.saveConfiguredApiProfile(
    { ...configuredInput, id: first.id, name: 'first', reasoningTier: 'max' }, 'key-rotated', secrets,
  ), /原有配置没有被改动/);
  assert.equal(secrets.values.get(first.keyRef), 'key-first');
  assert.equal(secrets.values.size, 1);
  storage.setItem = write;
  assert.equal((await api.listApiProfiles()).length, 1);
  assert.equal((await api.listApiProfiles())[0].reasoningTier, 'low');
});

test('R2-1 editing an existing profile to a different endpoint never reuses or overwrites the old credential slot', async () => {
  const storage = memoryStorage();
  const secrets = memorySecrets();
  const api = loadProfileStore(storage);
  const first = await api.saveConfiguredApiProfile(
    { ...configuredInput, id: null, name: 'first', endpoint: 'https://first.invalid/v1' },
    'key-first',
    secrets,
  );
  // Same endpoint rename with empty key keeps its own credential slot.
  const renamed = await api.saveConfiguredApiProfile(
    { ...configuredInput, id: first.id, name: 'first-renamed', endpoint: 'https://first.invalid/v1' },
    '',
    secrets,
  );
  assert.equal(renamed.keyRef, first.keyRef);
  assert.equal(secrets.values.get(first.keyRef), 'key-first');

  // Changing endpoint with empty key is refused with zero writes.
  const before = storage.data.get('shineword.api.profiles.v2');
  await assert.rejects(api.saveConfiguredApiProfile(
    { ...configuredInput, id: first.id, name: 'moved', endpoint: 'https://other.invalid/v1' },
    '',
    secrets,
  ), /更换端点后不能沿用原密钥/);
  assert.equal(storage.data.get('shineword.api.profiles.v2'), before);
  assert.equal((await api.loadApiProfile()).endpoint, 'https://first.invalid/v1');
  assert.equal(secrets.values.get(first.keyRef), 'key-first');
  assert.equal(secrets.values.size, 1);

  // Changing endpoint with a new key allocates a fresh slot and rolls back cleanly if publish fails.
  const write = storage.setItem;
  storage.setItem = async (key, value) => {
    if (key === 'shineword.api.profiles.v2') throw new Error('injected write fault');
    return write(key, value);
  };
  await assert.rejects(api.saveConfiguredApiProfile(
    { ...configuredInput, id: first.id, name: 'moved', endpoint: 'https://other.invalid/v1' },
    'key-other',
    secrets,
  ), /原有配置没有被改动/);
  assert.equal(secrets.values.get(first.keyRef), 'key-first');
  assert.equal(secrets.values.size, 1);

  storage.setItem = write;
  const moved = await api.saveConfiguredApiProfile(
    { ...configuredInput, id: first.id, name: 'moved', endpoint: 'https://other.invalid/v1' },
    'key-other',
    secrets,
  );
  assert.equal(moved.id, first.id);
  assert.equal(moved.endpoint, 'https://other.invalid/v1');
  assert.notEqual(moved.keyRef, first.keyRef);
  assert.equal(secrets.values.get(first.keyRef), 'key-first');
  assert.equal(secrets.values.get(moved.keyRef), 'key-other');
  assert.equal((await api.listApiProfiles()).length, 1);
});
