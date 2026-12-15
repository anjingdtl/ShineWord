'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {CampaignSession}=require('../dist/application/campaign/session');
const {adventureObjects,evidenceIdeas,phraseIdeas}=require('../dist/application/campaign/adventureIdeas');
const {harbor,approve,execute}=require('./helpers/harbor.cjs');
const ids=moves=>moves.map(m=>m.methodId);

async function scene(t,role='pilot',route='',roll=3){
  const {db,deps,start}=harbor();
  t.after(()=>db.close());
  const {campaignId,branchId}=await start('ideas',role,'crossing-v1');
  const session=new CampaignSession(deps);
  const at={campaignId,branchId};
  let rolls=0;
  deps.random.nextIntInclusive=()=>{rolls++;return roll};
  const play=async id=>{
    const result=await execute(session,at,id);
    await session.resumePostProcessing(branchId);
    return result;
  };
  if(route)for(const id of route.split(' '))await play(id);
  const read=()=>session.listDecision(at);
  const {story,steps,decisionPoint,featuredRefs}=await read();
  const text=raw=>phraseIdeas(story,steps,raw);
  const bag=(...keys)=>evidenceIdeas(story,steps,keys);
  const preview=step=>session.previewMove({...at,stateVersion:decisionPoint.stateVersion,candidateRef:step.candidateRef});
  return {at,session,play,read,text,bag,preview,story,steps,decisionPoint,featuredRefs,db,deps,rolls:()=>rolls};
}

test('G04 office: same action from scene, inventory, suggestion and free expression; previews never spend a number',async t=>{
  const h=await scene(t,'pilot','pledge inspect');
  const copy=h.steps.find(s=>s.methodId==='copy');
  assert.equal(h.featuredRefs[0],copy.candidateRef);
  assert.ok(h.featuredRefs.includes(h.steps.find(s=>s.methodId==='profession').candidateRef));
  assert.equal(h.featuredRefs.length,3);
  assert.equal(h.steps.length,4);
  assert.equal(h.story.remaining,1);
  assert.equal(h.rolls(),2);
  const view=adventureObjects(h.steps);
  assert.deepEqual(view.flatMap(p=>ids(p.moves)).sort(),ids(h.steps).sort());
  const fromScene=view.find(obj=>obj.name==='柜台').moves.find(m=>m.methodId==='copy');
  const mark=h.bag('receipt');
  const said=h.text('能不能凭回执去补抄？');
  assert.deepEqual(ids(mark.moves),['copy']);
  assert.deepEqual(ids(said.moves),['copy']);
  assert.deepEqual(ids(h.text('可不可以凭回执补抄').moves),['copy']);
  assert.ok(!ids(h.text('不能补抄，我要找阿苇').moves).includes('copy'));
  assert.deepEqual(h.bag('proof').moves,[]);
  const base=await h.preview(copy);
  for(const step of [fromScene,mark.moves[0],said.moves[0]]){
    assert.equal(step,copy);
    assert.deepEqual(await h.preview(step),base);
  }
  assert.equal(h.rolls(),2);
  assert.equal((await h.read()).story.remaining,1);
  await h.session.playTurn({...h.at,intent:copy.firstStepIntent,guidanceChoice:base.choice});
  await h.session.resumePostProcessing(h.at.branchId);
  assert.equal(h.rolls(),2);
  assert.equal((await h.read()).decisionPoint.stateVersion,3);
  const entries=await h.session.adventureHistory(h.at.campaignId,h.at.branchId);
  assert.deepEqual(entries.map(e=>e.version),[1,2,3]);
  assert.deepEqual(entries[1].dice.rolls,[3,3]);
  assert.match(entries[2].text,/抄下/);
  assert.equal(JSON.stringify(entries).includes('能不能'),false);
});

test('negative, hypothetical and unmatched phrases only narrow visible options; no request, draft, candidate or reroll',async t=>{
  const h=await scene(t,'pilot','pledge');
  const changes=()=>h.db.prepare('select total_changes() n').get().n;
  const prior=changes();
  assert.equal(h.story.identity.talent.includes('船务'),true);
  assert.deepEqual(ids(h.text('别查票根，先去找阿苇').moves),['testify']);
  assert.deepEqual(ids(h.text('我把票给小满，自己上船值夜').moves),['profession']);
  assert.match(h.text('想让两边都再等等').note,/不能延后/);
  assert.ok(!h.text('要是公开她的名字呢？').moves.some(s=>s.methodId==='public'));
  assert.deepEqual(h.bag('testimony').moves,[]);
  assert.deepEqual(h.bag('seal','signatures').moves,[]);
  assert.equal(h.rolls(),0);
  assert.equal(changes(),prior);
  const reserved=h.steps.find(s=>!h.featuredRefs.includes(s.candidateRef));
  const preview=await h.preview(reserved);
  assert.equal(preview.adjudication,'fixed');
  assert.equal(changes(),prior);
  await h.session.playTurn({...h.at,intent:preview.step.firstStepIntent,guidanceChoice:preview.choice});
  await h.session.resumePostProcessing(h.at.branchId);
  assert.equal((await h.read()).story.remaining,1);
});

test('private seal and proof route to the real appeal before a separate decision; joint filing is not public evidence',async t=>{
  const h=await scene(t,'clerk','pledge profession petition');
  const marks=h.story.clues.map(c=>c.key).sort();
  assert.deepEqual(marks,['duty','proof','seal','signatures']);
  const combination=h.bag('proof','seal');
  assert.equal(combination.moves.length,1);
  assert.match(combination.note,/这次只递状/);
  assert.deepEqual(ids(combination.moves),['appeal']);
  assert.deepEqual(ids(h.text('我拿联署去印房，别写证人的姓名').moves),['appeal']);
  assert.deepEqual(h.bag('duty').moves,[]);
  const preview=await h.preview(combination.moves[0]);
  assert.equal(preview.choice.costHash,(await approve(h.session,h.at,'appeal')).guidanceChoice.costHash);
  assert.match(preview.price,/全渡口/);
  assert.match(preview.price,/不公开/);
  await h.play('appeal');
  const depart=await h.read();
  assert.equal(depart.decisionPoint.stateVersion,4);
  assert.equal(depart.story.end,undefined);
  assert.deepEqual(ids(evidenceIdeas(depart.story,depart.steps,['seal','proof']).moves),['private']);
  await assert.rejects(h.session.playTurn({...h.at,intent:preview.step.firstStepIntent,guidanceChoice:preview.choice}));
});

for(const [role,route,board] of [['clerk','pledge profession testify medicine',false],['pilot','pledge profession testify medicine',true],
  ['pilot','reserve petition testify medicine',false]]) {
  test('no silent half action for duty and public risk: '+role+' / '+route,async t=>{
    const h=await scene(t,role,route);
    const joint=h.text('我把票给小满，自己上船值夜');
    assert.deepEqual(ids(joint.moves),['give']);
    assert.equal(joint.note.includes('一起上船'),board);
    assert.equal(joint.note.includes('留在北岸'),!board);
    const consequence=h.text('如果当众念出她的名字呢？');
    assert.deepEqual(ids(consequence.moves),['public']);
    const before=await h.preview(consequence.moves[0]);
    assert.ok(before.confirm);
    assert.match(before.price,/停工/);
    assert.equal(before.price.includes('失信'),route.startsWith('pledge'));
    assert.equal((await h.read()).decisionPoint.stateVersion,4);
    assert.equal(h.db.prepare('select count(*) n from llm_request_attempts').get().n,0);
  });
}

test('a warm book never authenticates a new byte on the strength of cached IDs or digest fields', async t=>{
  const h=await scene(t,'clerk','');
  const { authenticateAdventure }=require('../dist/application/campaignPlan/compileAuthoredAdventure');
  const { canonicalJsonOf,sha256HexOf }=require('../dist/application/campaignPlan/hashing');
  const { createWorldRuleConfiguration,requireCompiledRules }=require('../dist/application/content/runtimeRules');
  const summary=await h.session.getSummary(h.at.campaignId,h.at.branchId);
  assert.equal(Object.hasOwn(summary,'basePackage'),false);
  assert.equal(Object.hasOwn(summary,'allCards'),false);
  const pkg=await h.deps.worldStore.getWorldPackage(summary.worldId,1);
  const planString=h.db.prepare('select plan_json from campaign_plan_revisions').get().plan_json;
  const artifactString=h.db.prepare('select artifact_json from campaign_content_artifacts').get().artifact_json;
  const plan=JSON.parse(planString), artifact=JSON.parse(artifactString),intent=summary.state.campaignRuntime.intent;
  const auth=()=>authenticateAdventure(pkg,h.at.campaignId,plan,[artifact],intent);
  assert.equal((await auth()).role,'clerk');
  const oldText=plan.longTermGoal;
  plan.longTermGoal+='!';
  await assert.rejects(auth(),/不一致/);
  h.db.prepare('update campaign_plan_revisions set plan_json=?').run(JSON.stringify(plan));
  await assert.rejects(h.read(),/hash/);
  h.db.prepare('update campaign_plan_revisions set plan_json=?').run(planString);
  plan.longTermGoal=oldText;
  assert.equal((await auth()).role,'clerk');
  artifact.situations[0].definition.methods[0].firstStep.intent+='!';
  await assert.rejects(auth(),/不一致/);
  h.db.prepare('update campaign_content_artifacts set artifact_json=?').run(JSON.stringify(artifact));
  await assert.rejects(h.read(),/哈希/);
  const { contentHash, ...body }=artifact;
  artifact.contentHash=sha256HexOf(canonicalJsonOf(body));
  assert.notEqual(contentHash,artifact.contentHash);
  await assert.rejects(auth(),/不一致/);
  Object.assign(artifact,JSON.parse(artifactString));
  assert.equal((await auth()).role,'clerk');
  pkg.entries[0].definition.name='changed';
  await assert.rejects(auth(),/版本或内容/);
  const r=createWorldRuleConfiguration('demo',1,'daily');
  requireCompiledRules(r);
  r.vocabulary.hp='changed';
  assert.throws(()=>requireCompiledRules(r),/配置|configuration|hash/i);
  assert.equal(h.rolls(),0);
});
