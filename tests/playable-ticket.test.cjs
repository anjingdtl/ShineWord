'use strict';
const { test }=require('node:test');
const assert=require('node:assert/strict');
const {mkdtempDisposableSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const {spawnSync}=require('node:child_process');
const {harbor,approve,execute}=require('./helpers/harbor.cjs');
const {assertEnding}=require('./helpers/traceTicket.cjs');
const {CampaignSession}=require('../dist/application/campaign/session');

for (const cut of ['staged','rolled','candidate','transaction','committed','indexed','finished']) {
  test(`G05 process termination at ${cut}: durable roll, single receipt & drained outbox`,async t=>{
    const dir=mkdtempDisposableSync(join(tmpdir(),'shine-ticket-'));
    const file=join(dir.path,'crash.sqlite');
    try {
      const child=spawnSync(process.execPath,[require.resolve('./helpers/crashTicket.cjs'),file,cut],{timeout:30000,encoding:'utf8'});
      assert.equal(child.status,72,child.stderr);
      const {db,deps}=harbor(file,false);
      try {
        const session=new CampaignSession(deps);
        const branchId=db.prepare("select branch_id from branches where campaign_id='crash'").get().branch_id;
        const at={branchId,campaignId:'crash'};
        const committed=['committed','indexed','finished'].includes(cut);
        const before=await session.listDecision(at);
        assert.equal(before.decisionPoint.stateVersion,committed?2:1);
        assert.equal(before.story.remaining,committed?1:2);
        assert.equal(before.story.clues.some(c=>c.title==='待查回执'),committed);
        const rolls=()=>db.prepare('select count(*) n from roll_records').get().n;
        assert.equal(rolls(),cut==='staged'?0:1);
        assert.equal(!!before.recoveryOnly,!committed);
        const pending=await session.pendingAdventure('crash',branchId);
        let throws=0;
        deps.random.nextIntInclusive=()=>{throws++;return 3};
        if(!committed){
          assert.deepEqual(before.steps,[]);
          assert.equal(pending.highest,cut==='staged'?undefined:3);
          await session.playTurn({...at,intent:pending.intent,turnIdOverride:pending.turnId});
        } else assert.equal(pending,null);
        if(cut==='indexed'){
          deps.episodic.store.saveTurnRecord=async()=>assert.fail('completed local index replayed');
        }
        // Advance only this worker's injected test clock, never the journal.
        session.postProcessing.input.clock=()=>new Date(Date.now()+180000);
        await session.resumePostProcessing(branchId);
        await session.resumePostProcessing(branchId);
        assert.equal(throws,cut==='staged'?2:0);
        assert.equal(rolls(),1);
        const finished=await session.listDecision(at);
        assert.equal(finished.decisionPoint.stateVersion,2);
        assert.equal(finished.story.remaining,1);
        assert.ok(finished.steps.some(s=>s.methodId==='copy'));
        assert.equal(finished.steps.some(s=>s.methodId==='inspect'),false);
        const state=await deps.turns.getState(branchId);
        assert.equal(state.situations[0].promises.length,1);
        assert.equal(state.situations[0].promises[0].status,'open');
        assert.equal(state.situations[1].counters.accepted,1);
        assert.equal(db.prepare("select count(*) n from turns where status='Committed' and committed_state_version>0").get().n,2);
        assert.equal(db.prepare("select count(*) n from frozen_turn_postprocess_outbox where status='succeeded' and episodic_indexed=1").get().n,2);
        assert.equal(db.prepare('select count(*) n from llm_request_attempts').get().n,0);
      }finally{db.close()}
    }finally{dir.remove()}
  });
}

const routes = [
  ['clerk', 'pledge profession petition appeal private'],
  ['pilot', 'pledge profession testify medicine give'],
  ['pilot', 'pledge profession testify medicine public'],
  ['pilot', 'pledge inspect:failure copy appeal private'],
  ['pilot', 'pledge petition inspect:failure appeal alone'],
  ['pilot', 'reserve inspect:severe_failure testify medicine public'],
  ['clerk', 'pledge profession petition medicine give'],
  ['pilot', 'pledge profession petition medicine give'],
];
for(const [role,actions] of routes){
  test('route 4.6 '+role+' '+actions,async t=>{
    const {db,deps,start}=harbor();t.after(()=>db.close());
    const {campaignId,branchId,snapshot}=await start('quay',role,'crossing-v1');
    const at={branchId,campaignId};
    const {plan}=await deps.planStore.getPlanRevision(snapshot.campaignRuntime.planBinding.planId,1);
    const trace=actions.split(' ');
    let rolls=0;
    deps.random.nextIntInclusive=()=>{rolls++;return actions.includes('severe_failure')?1:2};
    for(const [i,opt] of trace.entries()){
      const session=new CampaignSession(deps);
      const point=await session.listDecision(at);
      assert.equal(point.decisionPoint.stateVersion,i);
      assert.equal(point.story.remaining,[undefined,2,1,undefined,undefined][i]);
      if(i===4){
        const methods=point.steps.map(x=>x.methodId);
        assert.equal(methods.includes('public'),trace.includes('testify'));
        assert.equal(methods.includes('private'),trace.includes('appeal')&&trace.includes('pledge')&&
          (trace.includes('copy')||(role==='clerk'&&trace.includes('profession'))));
      }
      const [id,grade]=opt.split(':');
      const move=await approve(session,at,id);
      const result=await session.playTurn(move);
      if(grade)assert.equal(result.grade,grade);
      await session.resumePostProcessing(branchId);
    }
    const session=new CampaignSession(deps);
    const completed=await session.listDecision(at);
    assert.deepEqual(completed.steps,[]);
    assertEnding({role,trace,state:await deps.turns.getState(branchId),story:completed.story,plan});
    assert.equal(rolls,actions.includes('inspect:')?2:0);
    assert.equal(db.prepare('select count(*) n from llm_request_attempts').get().n,0);
  });
}

test('G03 failed check cannot be submitted by stale card, another phrase, bare command or double press', async t=>{
  const {db,deps,start}=harbor();t.after(()=>db.close());
  const {campaignId,branchId}=await start('dup','pilot','crossing-v1');
  const at={campaignId,branchId};
  let rolls=0;
  deps.random.nextIntInclusive=()=>{rolls++;return 3};
  const session=new CampaignSession(deps);
  await execute(session,at,'pledge');
  const card=await approve(session,at,'inspect');
  const duplicates=await Promise.allSettled([session.playTurn(card),new CampaignSession(deps).playTurn(card)]);
  assert.equal(duplicates.filter(o=>o.status==='fulfilled').length,1);
  await session.resumePostProcessing(branchId);
  for(const intent of [card.intent,'再看票根','先不要查票根','查票根也要收集签名']) {
    await assert.rejects(session.playTurn({...card,intent}));
    await assert.rejects(session.playTurn({...at,intent}));
  }
  const again=await session.listDecision(at);
  assert.equal(again.story.remaining,1);
  assert.ok(again.steps.some(step=>step.methodId==='copy'));
  assert.ok(!again.steps.some(step=>step.methodId==='inspect'));
  await assert.rejects(session.previewMove({...at,candidateRef:card.guidanceChoice.candidateRef,stateVersion:2}));
  assert.equal(rolls,2);
  assert.equal(db.prepare('select count(*) n from roll_records').get().n,1);
});

test('G06 same prefix reopens both ways; no public testimony by ID, no false promise',async t=>{
  const {db,deps,start}=harbor();t.after(()=>db.close());
  const {campaignId,branchId}=await start('two','pilot','crossing-v1');
  const at={campaignId,branchId};
  const session=new CampaignSession(deps);
  for(const id of ['pledge','testify','profession','medicine'])await execute(session,at,id);
  const first=await approve(session,at,'public');
  await execute(session,at,'give');
  await session.resumePostProcessing(branchId);
  const {branchId:alt}=await session.rewind({campaignId,sourceBranchId:branchId,atStateVersion:4,newBranchId:'public'});
  const side={...at,branchId:alt};
  await assert.rejects(session.playTurn({...first,branchId:alt}));
  await execute(session,side,'public');
  await session.resumePostProcessing(alt);
  assert.match((await session.listDecision(side)).story.promise,/失信/);
  assert.match((await session.listDecision(at)).story.promise,/守约/);
  const {branchId:other}=await session.rewind({campaignId,sourceBranchId:branchId,atStateVersion:0,newBranchId:'other'});
  const no={...at,branchId:other};
  for(const id of ['reserve','inspect','petition','appeal'])await execute(session,no,id);
  const decision=await session.listDecision(no);
  assert.equal(decision.story.promise,undefined);
  for(const key of ['public','private']){
    const candidateRef=decision.steps[0].candidateRef.replace(/:[^:]+$/,':'+key);
    await assert.rejects(session.previewMove({...no,stateVersion:4,candidateRef}));
    await assert.rejects(session.playTurn({...no,intent:first.intent,guidanceChoice:{...first.guidanceChoice,
      candidateRef,decisionPoint:decision.decisionPoint}}));
  }
  assert.equal((await deps.turns.getState(other)).stateVersion,4);
});

test('G08 unknown or replaced authored mapping never becomes an online save',async t=>{
  const {db,deps,start}=harbor();t.after(()=>db.close());
  const {campaignId,branchId}=await start('unavailable','pilot','crossing-v1');
  const session=new CampaignSession(deps);
  const at={campaignId,branchId};
  const approved=await approve(session,at,'pledge');
  const before=await deps.turns.getState(branchId);
  const {authenticateAdventure}=require('../dist/application/campaignPlan/compileAuthoredAdventure');
  const id=db.prepare('select world_id from campaigns where campaign_id=?').get(campaignId).world_id;
  const pkg=await deps.worldStore.getWorldPackage(id,1);
  for(const mappingVersion of ['foreign','authored-unknown-v2']){
    const damaged=structuredClone(pkg);
    damaged.manifest.mappingVersion=mappingVersion;
    await assert.rejects(authenticateAdventure(damaged,campaignId,undefined,[],undefined),/随包冒险/);
    deps.worldStore.getWorldPackage=async()=>damaged;
    assert.ok(await session.isAuthoredBranch(branchId));
    await assert.rejects(session.playTurn(approved));
    assert.deepEqual(await deps.turns.getState(branchId),before);
  }
  assert.equal(db.prepare('select count(*) n from llm_request_attempts').get().n,0);
});
