const test = require('node:test');
const assert = require('node:assert/strict');
const { fixture, baseEntries, NOW } = require('./helpers/phase9CampaignFixture.cjs');
const { buildPlanningContext } = require('../dist/application/campaignPlan/planningService');
const { buildLocalBaselineModel } = require('../dist/application/campaignPlan/localBaselinePlan');
const { frozenPlanJob } = require('../dist/application/campaignPlan/jobFreeze');
const { compileAndValidateCandidate } = require('../dist/application/campaignPlan/candidateCompile');

const counter = counterId => ({ template: 'situation_counter', situationId: 'self', counterId, delta: 1 });
const present = counterId => ({ kind: 'counter_at_least', situationId: 'self', counterId, minimum: 1 });
const survey = 'baseline-survey', close = 'baseline-engage', verify = 'baseline-verify';
const gradeWins = ['full_success', 'success'];

// E/F/G are an independent adversarial authored plan. The player must be able
// to see both exits even when the top-ranked route now needs preparation.
function addAlternatives(model) {
  const methods = model.firstSituation.methods;
  const inspect = methods.find(m => m.methodId === survey), finish = methods.find(m => m.methodId === close);
  finish.requires.condition = present('evidence');
  inspect.requires.condition = { kind: 'not', of: [{ kind: 'knowledge_known', entryId: 'lore-crates' }] };
  delete model.clues;
  for (const [grade, outcome] of Object.entries(inspect.outcomes)) {
    outcome.effects = [{ template: 'grant_knowledge', entryId: 'lore-crates' },
      counter(gradeWins.includes(grade) ? 'evidence' : 'seen')];
    if (!gradeWins.includes(grade)) outcome.resultFact = '找到了封签，却没认出落款。';
  }
  const pledge = structuredClone(finish), copy = structuredClone(finish);
  Object.assign(pledge, { methodId: 'surety', title: '请林凡具名作保', goal: '让知情人指认货箱',
    firstStep: { actionKind: 'talk', intent: '请林凡指认货箱，答应替他守夜' }, requires: {}, tradeoffs: '替林凡值守一夜' });
  Object.assign(copy, { methodId: 'copy', title: '逐箱抄录封签', goal: '用存根核对货主',
    firstStep: { actionKind: 'interact', intent: '逐箱抄录封签，再查存根' }, requires: { condition: present('seen') },
    tradeoffs: '额外花二十分钟核对' });
  for (const grade of gradeWins) {
    pledge.outcomes[grade].resultFact = '林凡指认了货箱。你答应今晚替他值班。';
    pledge.outcomes[grade].effects.push(counter('evidence'), { template: 'promise_create', situationId: 'self',
      promiseId: 'watch', promisorActorId: 'pc', promiseeActorId: 'tpl-lin', description: '替林凡值守一夜' });
    copy.outcomes[grade].resultFact = '存根印着货主的名字。';
    copy.outcomes[grade].effects.push(counter('evidence'), { template: 'clock_advance', minutes: 20 });
  }
  model.firstSituation.methods = [inspect, finish, pledge, copy];
}

async function compile({ change, lengthPreference = 'short', context, entries } = {}) {
  const seed = await fixture({ entries });
  try {
    const intent = { ...(await seed.planStore.getSetup('setup-t')).intent, lengthPreference };
    const { ctx } = await buildPlanningContext({ worldStore: seed.worlds, intent, protagonistSkills: ['skill-observation'] });
    context?.(ctx);
    const model = buildLocalBaselineModel({ ctx, intent, anchorTitle: '开局', worldTitle: '城巷' });
    change?.(model);
    const frozen = frozenPlanJob(intent, seed.profile, { system: '', user: '' }, ctx);
    const { errors } = compileAndValidateCandidate(frozen, model, {
      jobId: 'probe', setupId: intent.setupId, branchId: null, now: () => NOW, committedEvents: [],
    });
    assert.deepEqual(errors, []);
    return model;
  } finally { seed.db.close(); }
}

async function playable(t, die = 6, config = {}) {
  const model = await compile(config);
  const calls = [], rolls = [];
  const f = await fixture({ model, entries: config.entries, includeGuidance: true, lengthPreference: config.lengthPreference,
    random: { nextIntInclusive: (_, high) => (rolls.push(high), Math.min(die, high)) },
    onRequest: req => calls.push(req.role) });
  t.after(() => f.db.close());
  const ids = { campaignId: f.campaignId, branchId: f.branchId };
  const state = () => f.turns.getState(f.branchId);
  const current = () => f.session.ensureDecisionPointGuidance({ ...ids, sourceTurnId: 'probe', localOnly: true });
  const step = (g, id) => g.steps.find(s => s.candidateRef.endsWith(':' + id));
  async function pick(id, g) {
    g ??= await current();
    const item = step(g, id);
    assert.equal(item?.availability, 'available', id + ': ' + JSON.stringify(g.steps.map(s => [s.methodId, s.availability])));
    await f.session.playTurn({ ...ids, intent: item.firstStepIntent,
      guidanceChoice: { decisionPoint: g.decisionPoint, candidateRef: item.candidateRef } });
    return state();
  }
  return { ...f, model, calls, rolls, ids, state, current, step, pick };
}

function progressed(s, seconds) {
  assert.equal(s.clockSeconds, seconds);
  assert.equal(s.situations[0].status, 'resolved');
  assert.equal(s.situations[0].counters.evidence, 1);
  assert.equal(s.campaignRuntime.nodeStates[0].status, 'succeeded');
}

test('A: closing empty-handed is not executable; guaranteed manual verification can finish', async t => {
  const f = await playable(t);
  assert.notEqual(f.step(await f.current(), close)?.availability, 'available');
  progressed(await f.pick(verify), 2100);
  assert.deepEqual(f.rolls, []);
});
for (const example of ['B', 'E']) test(example + ': survey, then close with one proof', async t => {
  const f = await playable(t, 6, { change: example === 'E' ? addAlternatives : undefined });
  await f.pick(survey);
  progressed(await f.pick(close), 1500);
  assert.deepEqual(f.calls, ['Narrator', 'Narrator']);
});
for (const die of [1, 2]) test('C: an unsuccessful inspection is recorded, not a free reroll: ' + die, async t => {
  const f = await playable(t, die);
  await f.pick(survey);
  assert.notEqual(f.step(await f.current(), survey)?.availability, 'available');
  progressed(await f.pick(verify), 2700);
});
test('D: a negative, mixed, conditional or tentative free intent creates no turn or request', async t => {
  const f = await playable(t);
  const g = await f.current(), prior = await f.state();
  const turns = () => f.db.prepare('SELECT COUNT(*) n FROM turns').get().n;
  const originalTurns = turns(); // opening record is already committed
  for (const intent of ['我不想查看现场，先在门口等一等', '查看现场', '可以查看现场吗', '如果查看现场就离开',
    '查看现场再去另一个地方', f.step(g, survey).firstStepIntent + '？']) {
    await assert.rejects(f.session.playTurn({ ...f.ids, intent }), /选择|确认/);
  }
  assert.deepEqual(await f.state(), prior);
  assert.deepEqual(f.calls, []);
  assert.deepEqual(f.rolls, []);
  assert.equal(turns(), originalTurns);
});
for (const key of ['surety', 'copy']) test('F/G: failure shows both live exits, even when recommendation was blocked: ' + key, async t => {
  const f = await playable(t, 2, { change: addAlternatives });
  await f.pick(survey);
  const g = await f.current();
  assert.deepEqual(g.steps.slice(0, 2).map(x => x.methodId).sort(), ['copy', 'surety']);
  const next = await f.pick(key, g);
  progressed(next, key === 'surety' ? 1200 : 2700);
  assert.equal(next.situations[0].promises.length, Number(key === 'surety'));
  if (key === 'surety') assert.equal(next.situations[0].promises[0].status, 'open');
});
test('No contact, observation skill or known evidence: compile honest self-service alternatives', async () => {
  const model = await compile({ context(ctx) {
    ctx.presentActorRefs = [];
    ctx.visibleEntries = ctx.visibleEntries.filter(entry => !['skill', 'lore'].includes(entry.kind));
    ctx.protagonistSkills = new Set();
  } });
  const methods = model.firstSituation.methods;
  assert.ok(!methods.some(m => m.firstStep.targetEntryId || m.firstStep.skillId));
  assert.ok(methods.some(m => m.methodId === verify && !m.requires.condition));
});

test('An archived, already-closed stage remains unchanged and offers recovery advice', async t => {
  const f = await playable(t, 6, { change(model) {
    const original = model.firstSituation.methods.filter(m => [close, survey].includes(m.methodId));
    original.find(m => m.methodId === close).requires = {};
    model.firstSituation.methods = original;
  } });
  const s = await f.pick(close);
  assert.equal(s.campaignRuntime.nodeStates[0].status, 'active');
  const before = f.db.prepare('SELECT total_changes() n').get().n;
  assert.match((await f.session.listDecision(f.ids)).previousPlanGap, /回看.*分支.*规划/);
  assert.equal(f.db.prepare('SELECT total_changes() n').get().n, before);
  assert.deepEqual(await f.state(), s);
});

test('Same title, different costs: full local list survives display cap and rejects a stale tap', async t => {
  const f = await playable(t, 6, { change(model) {
    const base = model.firstSituation.methods.find(m => m.methodId === verify);
    for (const [index, minutes] of [25, 30].entries()) {
      const m = structuredClone(base);
      m.methodId = 'verify-' + index;
      m.firstStep.intent = '查对现场的第' + (index + 1) + '份记录';
      m.tradeoffs = '需额外 ' + minutes + ' 分钟';
      for (const grade of gradeWins) m.outcomes[grade].effects.find(e => e.template === 'clock_advance').minutes = minutes;
      model.firstSituation.methods.push(m);
    }
  } });
  const g = await f.current();
  const decision = await f.session.listDecision(f.ids);
  const hidden = decision.steps.find(s => s.methodId && s.availability === 'available' && !g.steps.some(step => step.candidateRef === s.candidateRef));
  assert.ok(hidden);
  assert.equal(decision.steps.filter(step => step.title === hidden.title).length, 3);
  await assert.rejects(f.session.playTurn({ ...f.ids, intent: hidden.firstStepIntent }), /确认|选择/);
  const choice = { ...f.ids, intent: hidden.firstStepIntent, guidanceChoice: {
    decisionPoint: decision.decisionPoint, candidateRef: hidden.candidateRef,
  } };
  await f.session.playTurn(choice);
  await assert.rejects(f.session.playTurn(choice), /失效/);
  assert.equal((await f.state()).stateVersion, 1);
});
for (const route of [verify, close, 'baseline-ask']) test('Long route ' + route + ' schedules two distinct consequences and consumes them once', async t => {
  const { settleCampaignProgress, readCampaignEventHistory } = require('../dist/application/campaignPlan/settlement');
  const { readBoundCampaignArtifacts } = require('../dist/application/campaignPlan/boundArtifacts');
  const entries = baseEntries();
  if (route === 'baseline-ask') entries.push({ ...entries[0], entryId: 'skill-diplomacy',
    definition: { name: '交涉', description: '与人交谈', attribute: 'social', allowUntrained: true, powerTier: 'ordinary', usage: 'social' } });
  const f = await playable(t, 6, { lengthPreference: 'long', entries });
  if (route === close) await f.pick(survey);
  const nextState = await f.pick(route);
  const historyEvents = await readCampaignEventHistory(f.adapter, f.branchId);
  assert.equal(historyEvents.filter(e => e.eventType === 'baseline_stage_mark').length, 1);
  assert.deepEqual(nextState.campaignRuntime.deferredConsequences.map(c => c.status), ['pending', 'pending']);
  const artifacts = await readBoundCampaignArtifacts(f.adapter, f.campaignId, nextState.campaignContentBinding);
  const { plan } = await f.planStore.getPlanRevision('plan-t', 1);
  // Only the provisional successor milestones are synthetic. The opening
  // record is from the real SQLite turn and the settlement reducer is shared.
  const finish = (stage, ordinal) => settleCampaignProgress({
    nextState, plan, artifacts, historyEvents, nextStateVersion: nextState.stateVersion + ordinal,
    turnId: 'continuation-' + ordinal, transactionEvents: [{ eventType: 'baseline_stage' + stage + '_done', payload: {} }],
  });
  finish(2, 1);
  const events = finish(3, 2);
  assert.deepEqual(nextState.campaignRuntime.deferredConsequences.map(c => c.status), ['discharged', 'discharged']);
  assert.equal(nextState.campaignRuntime.ending?.endingId, 'baseline-ending');
  assert.equal(events.filter(e => e.eventType === 'campaign_consequence_triggered').length, 2);
  assert.equal(finish(3, 3).filter(e => e.eventType === 'campaign_consequence_triggered').length, 0);
});

test('Draft text cannot infer consent to a question or choose a homonym hidden beyond the recommendations', async () => {
  const { resolveRecoverableGuidanceChoice } = require('../dist/application/guidance/recoveredChoice');
  const { decisionPointIdFor } = require('../dist/application/guidance/types');
  const binding = { branchId: 'b', campaignId: 'c', stateVersion: 1, decisionPointId: decisionPointIdFor('b', 1) };
  const recover = (intent, alternative = false) => resolveRecoverableGuidanceChoice({
    ...binding, intent, guidance: { decisionPoint: binding, steps: [
      { title: '验票', firstStepIntent: intent, availability: 'available', candidateRef: 'method:a:b' },
      ...(alternative ? [{ title: '验票', firstStepIntent: '只看票号', availability: 'available', candidateRef: 'method:a:c' }] : []),
    ] }, recovery: { expectedStateVersion: 1, intent, frozen: false, unknownAttemptIds: [] },
  });
  assert.equal(recover('我不想验票'), null);
  assert.equal(recover('能验票吗？'), null);
  assert.equal(recover('核对票根和底账', true), null);
  assert.equal(recover('核对票根和底账').candidateRef, 'method:a:b');
});
