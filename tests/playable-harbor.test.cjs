const { test } = require('node:test');
const assert = require('node:assert/strict');
const { harbor } = require('./helpers/harbor.cjs');
const { authenticateAdventure } = require('../dist/application/campaignPlan/compileAuthoredAdventure');
const { campaignMethodsForTurn } = require('../dist/application/campaignPlan/contentResolver');
test('real local publication + atomic adoption: two roles share one world, future boards remain dormant', async t => {
  const { db, start, deps } = harbor(); t.after(() => db.close());
  const first = await start();
  const other = await start('second','pilot');
  assert.equal(db.prepare('select count(*) as n from world_packages').get().n,1);
  assert.equal(first.snapshot.campaignRuntime.campaignStatus,'active');
  const runtime=first.snapshot.campaignRuntime;
  const { plan,intent } = await deps.planStore.getPlanRevision(runtime.planBinding.planId,1);
  const artifact = await deps.planStore.getArtifact(plan.contentArtifactRefs[0]);
  const pkg = await deps.worldStore.getWorldPackage(plan.baseWorldBinding.worldId,1);
  assert.equal((await authenticateAdventure(pkg,first.campaignId,plan,[artifact],intent)).role,'clerk');
  assert.equal(other.snapshot.campaignRuntime.intent.protagonistBinding.name,'渡工');
  assert.ok(artifact.situations.length >= 2);
  assert.deepEqual(first.snapshot.situations.filter(s=>s.status==='active').map(s=>s.situationId),[artifact.situations[0].entryId]);
  assert.deepEqual(campaignMethodsForTurn([artifact], new Set(), runtime),[]);
  const impostor=structuredClone(artifact);impostor.situations[1].definition.summary='冒名';
  await assert.rejects(authenticateAdventure(pkg,first.campaignId,plan,[impostor],intent), /不一致/);
  const replaced=structuredClone(pkg);replaced.entries[0].definition.name='同名世界';
  await assert.rejects(authenticateAdventure(replaced,first.campaignId,plan,[artifact],intent), /已变化/);
});

const { CampaignSession } = require('../dist/application/campaign/session');
test('flight mode, real no-provider Session, failed throw opens a new board and the second turn ends', async t => {
  const { db, start, deps } = harbor(); t.after(() => db.close());
  let calls = 0;
  deps.random.nextIntInclusive = () => (++calls, 1);
  const { campaignId,branchId } = await start();
  const session = new CampaignSession(deps);
  const play = async methodId => {
    const { decisionPoint,steps } = await session.listDecision({ campaignId,branchId });
    const step=steps.find(s=>s.methodId===methodId);
    assert.ok(step, JSON.stringify(steps));
    const preview=await session.previewMove({campaignId,branchId,stateVersion:decisionPoint.stateVersion,candidateRef:step.candidateRef});
    if(methodId==='wick') assert.deepEqual(preview.check,{diceCount:2,dieSides:6,difficulty:4,probability:0.75});
    assert.equal(preview.adjudication,'fixed');
    return session.playTurn({ campaignId,branchId,intent: step.firstStepIntent,guidanceChoice:preview.choice });
  };
  await assert.rejects(session.playTurn({campaignId,branchId,intent:'胡乱推进'}),/选择并确认/);
  await assert.rejects(session.rest({campaignId,branchId,kind:'short'}),/末班船/);
  const failed = await play('wick');
  assert.equal(failed.grade,'severe_failure');
  assert.equal(calls,2);
  const mid = await session.listDecision({campaignId,branchId});
  assert.deepEqual(mid.steps.map(s=>s.methodId).sort(),['path','pier']);
  const ending = await play('path');
  assert.equal(ending.grade,'automatic');
  assert.equal(calls,2);
  assert.deepEqual((await session.listDecision({campaignId,branchId})).steps,[]);
  const state=await deps.turns.getState(branchId);
  assert.equal(state.campaignRuntime.ending.endingId,'path');
  await session.resumePostProcessing(branchId);
});

const { approve,execute } = require('./helpers/harbor.cjs');
const { exportSave,validateSaveJson,restoreSave } = require('../dist/application/export/saveFile');
const when = '2026-12-15T03:57:00Z';
async function copy(from,at,to,newId) {
  const sha256Hex=from.hashProvider.sha256Hex;
  const {json,save}=await exportSave({ db:from.db,campaignId:at.campaignId,branchId:at.branchId,createdAt:when,sha256Hex });
  const validation=await validateSaveJson(json,sha256Hex);
  assert.ok(validation.ok,validation.errors.join(';'));
  assert.ok(json.includes('shineword-save-10'));
  const branchId=newId+'-main';
  await restoreSave({ db:to.db,save,sha256Hex,newCampaignId:newId,newBranchId:branchId,createdAt:when });
  return { campaignId:newId,branchId };
}

test('real save-10: restore midway even alongside original, branch, finish separately, export again',async t=>{
  const { db,start,deps }=harbor(); t.after(()=>db.close());
  const at=await start();
  const s=new CampaignSession(deps);
  await execute(s,at,'replace');
  await s.resumePostProcessing(at.branchId);
  const alt=await copy(deps,at,deps,'other');
  assert.equal((await s.listDecision(alt)).story.stage,(await s.listDecision(at)).story.stage);
  await execute(s,alt,'pier');
  await s.resumePostProcessing(alt.branchId);
  const branch=await s.rewind({ campaignId:alt.campaignId,sourceBranchId:alt.branchId,newBranchId:'choose-again',atStateVersion:1 });
  assert.equal(branch.stateVersion,1);
  const replay={campaignId:alt.campaignId,branchId:branch.branchId};
  await execute(s,replay,'path');
  await s.resumePostProcessing(replay.branchId);
  assert.equal((await deps.turns.getState(at.branchId)).stateVersion,1);
  assert.equal((await deps.turns.getState(alt.branchId)).campaignRuntime.ending.endingId,'pier');
  assert.equal((await deps.turns.getState(branch.branchId)).campaignRuntime.ending.endingId,'path');
  const replay2=await copy(deps,replay,deps,'third');
  assert.equal((await s.listDecision(replay2)).story.end.title,(await s.listDecision(replay)).story.end.title);
});

test('old save with missing content is refused; valid package can be installed independently', async t=>{
  const source=harbor(), target=harbor();t.after(()=>{source.db.close();target.db.close()});
  const at=await source.start();
  const s=new CampaignSession(source.deps);
  await execute(s,at,'replace');
  await s.resumePostProcessing(at.branchId);
  await assert.rejects(copy(source.deps,at,target.deps,'empty'),/world|package|世界|依赖|缺少/i);
  assert.equal(target.db.prepare('select count(*) n from campaigns').get().n,0);
  await target.start('local');
  const restored=await copy(source.deps,at,target.deps,'fresh');
  const other=new CampaignSession(target.deps);
  await execute(other,restored,'path');
  await other.resumePostProcessing(restored.branchId);
  assert.equal((await target.deps.turns.getState(restored.branchId)).campaignRuntime.ending.endingId,'path');
});

test('preview read-only; cost drift fails closed then online-configured Session uses no network, request or background planner',async t=>{
  const { db,start,deps }=harbor();t.after(()=>db.close());
  const at=await start();
  let accesses=0,rolls=0;
  const spy=new Proxy({}, { get() { accesses++;throw new Error('must not call provider'); } });
  const profile={ id:'synthetic',name:'offline test',model:'test',baseUrl:'https://invalid.example',capabilities:{ contextWindow:32000 } };
  deps.random.nextIntInclusive=()=>{rolls++;return 2};
  const s=new CampaignSession(deps,spy,profile);
  const before=db.prepare('SELECT total_changes() n').get().n;
  const p=await approve(s,at,'wick');
  assert.equal(db.prepare('SELECT total_changes() n').get().n,before);
  assert.equal(rolls,0);
  await assert.rejects(s.playTurn({...p,guidanceChoice:{...p.guidanceChoice,costHash:'forged'}}));
  assert.equal(rolls,0);
  const result=await s.playTurn(p);
  assert.equal(rolls,2);
  await assert.rejects(s.playTurn(p));
  assert.equal(rolls,2);
  await s.resumePostProcessing(at.branchId);
  const now=await s.listDecision(at);
  const prior=await s.explainTurn(at.campaignId,at.branchId,now.decisionPoint.sourceTurnId);
  assert.equal(prior.dice.highest,2);
  assert.equal(prior.dice.grade,result.grade);
  assert.ok(prior.text);
  await execute(s,at,'pier');
  await s.resumePostProcessing(at.branchId);
  for (const name of ['llm_request_attempts','llm_requests','campaign_plan_jobs','story_memory_batch_requests']) {
    assert.equal(db.prepare(`select count(*) n from ${name}`).get().n,0,name);
  }
  assert.equal(accesses,0);
  assert.equal(db.prepare("select count(*) n from frozen_turn_postprocess_outbox where status='succeeded'").get().n,2);
  assert.ok((await deps.episodic.store.listRecords(at.branchId,2)).length>=1);
});

for (const cut of ['prepared','candidate']) {
  test(`${cut} interruption: only original turn may resume; exact dice, one commit, no extra narration`, async t=>{
    const {db,start,deps}=harbor(); t.after(()=>db.close());
    const at=await start();
    const s=new CampaignSession(deps);
    let rolls=0,saves=0;
    deps.random.nextIntInclusive=()=>{rolls++;return 3};
    const save=deps.narratives.saveCandidate.bind(deps.narratives);
    deps.narratives.saveCandidate=async entry=>{
      saves++;
      if(cut==='candidate') await save(entry);
      throw new Error('simulated power loss');
    };
    const play=await approve(s,at,'wick');
    await assert.rejects(s.playTurn(play),/simulated power loss/);
    const decision=await s.listDecision(at);
    assert.ok(decision.recoveryOnly);
    assert.deepEqual(decision.steps,[]);
    assert.equal(rolls,2);
    const restored=new CampaignSession(deps);
    const resume=await restored.pendingAdventure(at.campaignId,at.branchId);
    assert.equal(resume.highest,3);
    await assert.rejects(restored.playTurn(play));
    deps.narratives.saveCandidate=async entry=>{saves++;return save(entry)};
    const result=await restored.playTurn({campaignId:at.campaignId,branchId:at.branchId,turnIdOverride:resume.turnId,intent:resume.intent});
    await restored.resumePostProcessing(at.branchId);
    assert.equal(result.grade,'failure');
    assert.equal((await deps.turns.getState(at.branchId)).stateVersion,1);
    assert.equal(db.prepare("select count(*) n from turns where status='Committed' and committed_state_version>0").get().n,1);
    assert.equal(rolls,2);
    assert.equal(saves,cut==='candidate'?1:2);
    assert.equal(await restored.pendingAdventure(at.campaignId,at.branchId),null);
  });
}

test('mobile runtime and shelf: no construction, schedule, transport, secret or ledger increment; withdrawn new play still resumes',async t=>{
  const {loadMobileModule,sha}=require('./helpers/mobileHarness.cjs');
  const {SqliteLlmLedgerStore}=require('../dist/infra/sqlite/sqliteLlmLedgerStore');
  const {SqliteStoryMemoryStore}=require('../dist/application/memory/storyMemoryRepository');
  const { db,deps,start }=harbor(); t.after(()=>db.close());
  const touches=[];
  const reject=part=>{touches.push(part);throw new Error(part)};
  const runtime={...deps,episodic:deps.episodic.store,llmLedger:new SqliteLlmLedgerStore(deps.db),
    storyMemory:new SqliteStoryMemoryStore(deps.db)};
  const database={getDatabaseRuntime:async()=>runtime};
  const api=loadMobileModule('mobile/src/runtime.ts',{
    './database':database,
    './nativeCrypto':{nativeSha256:sha,createNativeRandomBytes:()=>({nextByte:()=>reject('RNG')})},
    './llmScheduler':{schedulerForProfile:()=>reject('schedule'),setSchedulerActivity(){}},
    './secureKeyStore':{KeychainSecretStore:class {constructor(){reject('secret')}}},
    './fetchTransport':{FetchHttpTransport:class {constructor(){reject('transport')}}},
    './llmExecutionBridge':{acquirePlanningExecution:async()=>reject('execution')},
    './profileStore':{loadApiProfile:async()=>reject('profile')},
  });
  const mobile=loadMobileModule('mobile/src/adventure.ts',{'./runtime':api,'./database':database});
  assert.equal(await mobile.lastAdventure(),null);
  const {campaignId,branchId}=await start('old','pilot','lantern-v1');
  const at={campaignId,branchId};
  assert.equal((await mobile.readAdventure(at)).version,0);
  const s=await api.createLocalSession();
  await execute(s,at,'replace');
  await s.resumePostProcessing(at.branchId);
  mobile.adventureFeatures.newRuns=false;
  await assert.rejects(mobile.beginHarbor('pilot'),/继续/);
  const loaded=await mobile.lastAdventure();
  assert.deepEqual(loaded.coords,at);
  const back=await mobile.readAdventure(loaded.coords);
  assert.equal(back.version,1);
  assert.ok(back.previous.text);
  await execute(s,at,'pier');
  await s.resumePostProcessing(at.branchId);
  assert.ok((await mobile.readAdventure(at)).story.end);
  const fork=await s.rewind({campaignId:at.campaignId,sourceBranchId:at.branchId,newBranchId:'new-choice',atStateVersion:1});
  const another={ campaignId:at.campaignId,branchId:fork.branchId };
  assert.equal((await mobile.readAdventure(another)).version,1);
  await execute(s,another,'path');
  await s.resumePostProcessing(another.branchId);
  const archived=await api.exportCampaignSave(another.campaignId,another.branchId);
  const restored=await api.importCampaignSave(archived.json);
  assert.equal((await mobile.readAdventure(restored)).story.end.title,(await mobile.readAdventure(another)).story.end.title);
  assert.equal(db.prepare('select count(*) n from llm_request_attempts').get().n,0);
  mobile.adventureFeatures.newRuns=true;
  const current=await mobile.beginHarbor('pilot');
  assert.equal((await mobile.readAdventure(current)).version,0);
  for(const id of ['pledge','profession','testify','medicine','give']) {
    await execute(s,current,id);
    await s.resumePostProcessing(current.branchId);
  }
  const done=await mobile.readAdventure(current);
  assert.equal(done.version,5);
  assert.equal(done.story.end.title,'一票送人');
  assert.equal((await mobile.readAdventure(restored)).version,2);
  assert.equal(db.prepare('select count(*) n from llm_request_attempts').get().n,0);
  assert.deepEqual(touches,[]);
});
