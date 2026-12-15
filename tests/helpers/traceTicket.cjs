// Bounded production traversal. This does NOT compute reachability by
// incrementing a parallel state machine: every successor is a real committed
// Session turn, using save-compatible forks of its actual preceding branch.
'use strict';
const assert = require('node:assert/strict');
const {harbor} = require('./harbor.cjs');
const {CampaignSession} = require('../../dist/application/campaign/session');
const {validateAuthoredBoard} = require('../../dist/application/campaignPlan/compileAuthoredAdventure');
const {evaluateCondition,snapshotConditionFacts} = require('../../dist/domain/situations/conditions');
const {createHash} = require('node:crypto');
const fingerprint = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

function assertEnding({ role, trace, state, story, plan }) {
  const [opening,first,second,assignment,id] = trace;
  const runtime = state.campaignRuntime;
  const facts = snapshotConditionFacts({...state,cards:state.cards.map(c=>c.card),playerActorId:'pc',campaignNodeStates:runtime.nodeStates});
  const matches = plan.possibleEndings.filter(e=>evaluateCondition(e.condition,facts).value);
  assert.deepEqual(matches.map(e=>e.endingId),[id]);
  assert.equal(runtime.ending.endingId,id);
  assert.equal(runtime.campaignStatus,'completed');
  assert.equal(runtime.nodeStates.filter(n=>n.status==='succeeded').length,4);
  assert.equal(state.stateVersion,5);
  const tickets=state.situations[1].counters;
  assert.equal(tickets.accepted,2);
  assert.deepEqual(Object.keys(state.situations[3].counters),[id]);
  const firm=opening==='pledge';
  const promises=state.situations.flatMap(s=>s.promises);
  assert.equal(promises.length,firm?1:0);
  if(firm) {
    assert.equal(promises[0].status,id==='public'?'broken':'fulfilled');
    assert.equal(promises[0].createdAtVersion,1);
    assert.equal(promises[0].resolvedAtVersion,5);
    const cid=id==='public'?'exposed':'kept';
    assert.deepEqual(runtime.deferredConsequences.filter(c=>c.status==='discharged').map(c=>c.consequenceId),[cid]);
    assert.equal(runtime.deferredConsequences.filter(c=>c.status==='cancelled'&&c.cancelReason==='campaign_ended').length,1);
  }
  assert.equal(runtime.deferredConsequences.length,firm?2:0);
  assert.ok(story.end);
  const details=story.epilogue.map(row=>row.body).join('');
  const work=[first,second].includes('profession');
  const joint=[first,second].includes('petition');
  const early=assignment==='medicine'||id==='alone';
  const both=['public','private'].includes(id)||(work&&role==='pilot'&&id==='give');
  assert.equal(story.end.description.includes('你和小满都过了江'),both);
  assert.equal(story.end.description.includes('准时')||story.end.description.includes('赶在天亮前'),early);
  assert.equal(details.includes('接不了早班'),role==='clerk'&&work);
  assert.equal(details.includes('整夜守在舱里'),role==='pilot'&&work&&id==='give');
  assert.equal(details.includes('不再信你'),firm&&id==='public');
  assert.equal(details.includes('你守住了'),firm&&id!=='public');
  assert.equal(details.includes('停工'),id==='public');
  assert.equal(details.includes('全渡口'),joint&&assignment==='appeal');
  assert.equal(details.includes('优先复查'),assignment==='appeal'&&trace.includes('inspect:failure')&&!trace.includes('copy'));
  assert.equal(details.includes('拒查申诉'),assignment==='appeal'&&trace.includes('inspect:severe_failure'));
}

// The tree is built entirely from Session results. Count neither raw method IDs
// nor different dice as outcomes. Keep facts that the ending checks above
// verified were actually consumed (no clock ticks, flags or cosmetic text).
function consequenceKey(state,story) {
  const details=story.epilogue.map(row=>row.body).join('');
  return JSON.stringify([
    state.campaignRuntime.ending.endingId,
    state.situations.flatMap(s=>s.promises).map(p=>p.status),
    story.end.description.includes('你和小满都过了江'),
    story.end.description.includes('快艇送的药'),
    ...['接不了早班','整夜守在舱里','停工','全渡口','优先复查','拒查申诉'].map(k=>details.includes(k)),
  ]);
}

// For each real prefix, group ALL successor leaves by player action (not
// rolled grade). A different price alone is insufficient: some consumed
// result must actually be available from one action and not the other.
function auditChoices(leaves,prices) {
  const suffixes=new Map();
  for(const {trace,key} of leaves) {
    for(const [i,token] of trace.entries()){
      const prefix=trace.slice(0,i).join('>');
      if(!suffixes.has(prefix))suffixes.set(prefix,new Map());
      const moves=suffixes.get(prefix);
      const action=token.split(':')[0];
      if(!moves.has(action))moves.set(action,new Set());
      moves.get(action).add(key);
    }
  }
  assert.equal(suffixes.size,prices.size);
  const histogram={};
  for(const {trace} of leaves){
    let count=0;
    for(const [i,token] of trace.entries()){
      const prefix=trace.slice(0,i).join('>');
      const own=token.split(':')[0];
      const cost=prices.get(prefix);
      const moves=suffixes.get(prefix);
      assert.deepEqual([...moves.keys()].sort(),[...cost.keys()].sort());
      const actual=moves.get(own);
      if([...moves].some(([alternative,results])=>
        alternative!==own && cost.get(own)!==cost.get(alternative) &&
        (actual.size!==results.size || [...actual].some(f=>!results.has(f)))))count++;
    }
    assert.ok(count>=4,`only ${count} consequential choices: ${trace.join('>')}`);
    histogram[count]=(histogram[count]??0)+1;
  }
  return {prefixes:suffixes.size,byConsequentialCount:histogram};
}

async function traverse(role,emit=()=>{}) {
  const {start,db,deps} = harbor();
  try {
    const {campaignId,branchId,snapshot}=await start('traverse-'+role,role,'crossing-v1');
    const session = new CampaignSession(deps);
    const {plan}=await deps.planStore.getPlanRevision(snapshot.campaignRuntime.planBinding.planId,1);
    const artifact=await deps.planStore.getArtifact(plan.contentArtifactRefs[0]);
    const {entries}=await deps.worldStore.getWorldPackage(plan.baseWorldBinding.worldId,1);
    let count=0,forks=0,rolls=0,calls=0,undiced=0,terminal=0;
    const reached=[0,0,0,0,0,0],endings={private:0,public:0,give:0,alone:0};
    const routeSignatures=new Set(),prices=new Map(),leaves=[];
    async function visit(branchId,trace) {
      const at={campaignId,branchId};
      const state=await deps.turns.getState(branchId);
      const d=await session.listDecision(at);
      const version=state.stateVersion;
      assert.ok(version<=5&&++count<1000,'bounded traversal exceeded its budget');
      reached[version]++;
      assert.equal(d.decisionPoint.stateVersion,trace.length);
      assert.equal(version,trace.length);
      assert.ok(!d.recoveryOnly);
      const rt=state.campaignRuntime;
      if(version===5){
        assert.deepEqual(d.steps,[]);
        assertEnding({role,trace,state,story:d.story,plan});
        const key=trace.join('>');
        assert.ok(!routeSignatures.has(key));
        routeSignatures.add(key);
        leaves.push({trace,key:consequenceKey(state,d.story)});
        terminal++;
        if(!trace.some(x=>x.startsWith('inspect:')))undiced++;
        endings[rt.ending.endingId]++;
        if(terminal%50===0)emit({role,terminal,visited:count});
        return;
      }
      const id=['counter','office','office','errand','depart'][version];
      assert.equal(rt.primaryNodeId,id);
      assert.equal(rt.campaignStatus,'active');
      assert.deepEqual(validateAuthoredBoard(plan,artifact,state,entries,id),[]);
      const expected=plan.nodes.find(n=>n.nodeId===id).situationRef;
      const methods=d.steps.map(step=>step.methodId);
      assert.ok(methods.length>=2,'fewer than two free decisions: '+methods);
      assert.equal(methods.length,new Set(methods).size);
      assert.ok(d.steps.every(s=>s.tradeoffs.trim()));
      prices.set(trace.join('>'),new Map(d.steps.map(s=>[s.methodId,s.tradeoffs])));
      assert.ok(d.steps.every(step=>step.situationId===expected&&step.availability==='available'));
      if(id==='office') {
        assert.equal(d.story.remaining,3-version);
        if(version===2)assert.ok(!methods.includes(trace[1].split(':')[0]));
        if(trace.includes('inspect:failure'))assert.ok(methods.includes('copy'));
        else assert.ok(!methods.includes('copy'));
        if(role==='clerk'&&trace.includes('profession'))assert.ok(!methods.includes('inspect'));
      }
      if(id==='depart'){
        assert.equal(methods.includes('private'),trace[0]==='pledge'&&trace[3]==='appeal'&&
          (trace.includes('inspect:success')||trace.includes('copy')||role==='clerk'&&trace.includes('profession')));
        assert.equal(methods.includes('public'),trace.includes('testify'));
        assert.ok(methods.includes('give')&&methods.includes('alone'));
      }
      const moves=d.steps.flatMap(step=>step.methodId==='inspect'
        ? [[step,4,'success'],[step,2,'failure'],[step,1,'severe_failure']]
        : [[step,null,'automatic']]);
      // A sibling always starts from this exact prefix, never from a
      // reconstructed letter ledger or from the previous sibling's results.
      for(const [i,[step,roll,grade]] of moves.entries()){
        const playAt={...at};
        if(i) {
          const fork=await session.rewind({campaignId,sourceBranchId:branchId,atStateVersion:version,newBranchId:'alt-'+(++forks)});
          playAt.branchId=fork.branchId;
          assert.equal(fork.stateVersion,version);
        }
        const move=step.methodId+(roll?':'+grade:'');
        try {
          const forkState=await deps.turns.getState(playAt.branchId);
          for(const field of ['stateVersion','clockMinutes','clockSeconds','discoveries','situations','actors']) {
            assert.deepEqual(forkState[field],state[field], 'fork changed '+field);
          }
          const prior=rolls;
          deps.random.nextIntInclusive=(min,max)=>{assert.equal(min,1);assert.equal(max,6);assert.ok(roll);rolls++;return roll};
          const preview=await session.previewMove({...playAt,stateVersion:version,candidateRef:step.candidateRef});
          assert.equal(preview.step.methodId,step.methodId);
          assert.equal(preview.adjudication,'fixed');
          assert.equal(preview.price,step.tradeoffs);
          assert.equal(!!preview.check,!!roll);
          if(roll)assert.deepEqual(preview.check,{diceCount:2,dieSides:6,difficulty:4,probability:0.75});
          if(roll||version===2||version===4)assert.ok(preview.confirm);
          if(step.methodId==='public')assert.equal(preview.price.includes('失信'),trace.includes('pledge'));
          assert.equal(rolls,prior);
          calls++;
          const result=await session.playTurn({...playAt,intent:preview.step.firstStepIntent,guidanceChoice:preview.choice});
          assert.equal(result.grade,grade);
          assert.equal(rolls-prior,roll?2:0);
          await session.resumePostProcessing(playAt.branchId);
          await visit(playAt.branchId,[...trace,move]);
        } catch(e){e.message=move+' → '+e.message;throw e;}
      }
    }
    await visit(branchId,[]);
    assert.equal(db.prepare('select count(*) n from llm_request_attempts').get().n,0);
    assert.equal(db.prepare("select count(*) n from frozen_turn_postprocess_outbox where status!='succeeded'").get().n,0);
    const choices=auditChoices(leaves,prices);
    return {role,count,reached,endings,terminal,undiced,calls,forks,rolls,choices,routeHash:fingerprint([...routeSignatures].sort())};
  } finally {db.close();}
}
module.exports = {traverse,assertEnding};
if(require.main===module) {
  const log=record=>console.log(JSON.stringify(record));
  (async()=>{
    const totals={private:0,public:0,give:0,alone:0};
    let undecided=0,undiced=0,terminal=0;
    for(const role of ['clerk','pilot']) {
      const result=await traverse(role,log);
      log(result);
      undecided+=result.reached[4];terminal+=result.terminal;undiced+=result.undiced;
      for(const ending of Object.keys(totals))totals[ending]+=result.endings[ending];
    }
    assert.equal(undecided,180);assert.equal(terminal,457);assert.equal(undiced,132);
    assert.deepEqual(totals,{private:17,public:80,give:180,alone:180});
    log({PASS:true,undecided,terminal,undiced,totals});
  })().catch(e=>{console.error(e);process.exitCode=1});
}
