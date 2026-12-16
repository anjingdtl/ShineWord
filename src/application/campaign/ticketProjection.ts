import type { DecisionContext, DecisionStory } from './decisionProjection';
import type { GuidanceStepView } from '../guidance/types';
import { campaignClueEntryId } from '../campaignPlan/localCompile';

// This is a read model only. Conditions, prerequisites, counters, promises,
// outcomes and the selected ending still come exclusively from the engine.
export function ticketProjection(input: DecisionContext) {
  const { state, campaignContent: content, local, playerCard } = input;
  if (local?.edition !== 'crossing-v1' || !content || !state.campaignRuntime) return undefined;
  const rt = state.campaignRuntime;
  const at = (nodeId: string) => {
    const id = content.plan.nodes.find(n => n.nodeId === nodeId)?.situationRef;
    return state.situations?.find(s => s.situationId === id);
  };
  const office = at('office');
  const remaining = 2 - (office?.counters.accepted ?? 0);
  const pledged = at('counter')?.promises.find(p => p.promiseId === 'keep-name');
  const fast = at('errand')?.counters.fast === 1;
  const filed = at('errand')?.counters.filed === 1;
  const role = local.role;
  const stats = playerCard.attributes;
  const skills = input.entries
    .filter(e => e.kind === 'skill' && playerCard.skills[e.entryId])
    .map(e => (e.definition as {name: string}).name);
  const planKey = content.plan.planId.split(':import:')[0]!;
  const known = (key: string) => {
    const id = campaignClueEntryId(planKey,content.plan.revision,key);
    return state.discoveries?.find(d => d.actorId === playerCard.actorId && d.entryId === id);
  };
  // An inventory entry is a public, player-owned fact, not a grant. In
  // particular, only the SEAL counter (not an absent/open promise) gives
  // the seal and looking at it never consumes or changes anything.
  const clues: DecisionStory['clues'] = [];
  if (at('counter')?.counters.seal === 1) {
    clues.push({ key: 'seal', title: '阿苇的私印', description: '找到重号证据，委托阿苇到印房盖印，能保密补票。' });
  }
  for (const key of ['receipt','proof','refusal','duty','testimony','signatures']) {
    const d = known(key);
    if (!d) continue;
    const clue = content.artifacts.flatMap(a => a.clues ?? []).find(c => c.entryId === d.entryId);
    if (clue) clues.push({ key, title: clue.definition.title, description: clue.definition.text });
  }
  const night = role === 'pilot' && known('duty');
  const proof = known('proof');
  const risk = (id: string, base: string) => {
    switch (id) {
      case 'inspect': return remaining === 2
        ? '占一个号。看清就能证明重号；看不清可凭回执补抄。被拒查就只能申诉，不能再查。'
        : '最后一个号。看清能证明重号。失手后没时间补抄，只能留回执或拒查记录申诉。';
      case 'testify': return '只取证，不公开。交到检票口才能补票，阿苇会停工候审。'
        + (pledged ? '那样会违背你的承诺。' : '');
      case 'medicine': return '药准时到。印房将关门，' +
        (proof && pledged ? '就算有重号证据，也不能再盖印密核。' : '不能再递状。');
      case 'appeal': return [
        known('signatures') ? '交联署，全渡口复查。' : '登记个人申诉。',
        proof && pledged ? '私印可用，能密核补票。' : '',
        known('receipt') && !proof ? '有待查回执，明早优先复核。' : '',
        known('refusal') ? '附上拒查记录。' : '',
        '不公开姓名。除非独渡，药会晚到。',
      ].join('');
      case 'public': return '两人过江。' + (fast ? '药准时到。' : '听审登记耽搁送药。')
        + '阿苇停工候审，你须陪同。' + (pledged ? '你答应过保密，这会让你失信。' : '');
      case 'give': return (night ? '小满上船，你顶夜班同行。' : '小满上船，你留在北岸。')
        + (fast ? '药已经送出，能准时到。' : '你不能亲自送药，药会晚到。') + '不公开姓名。';
      case 'alone': return (fast ? '药已经送出。' : '你亲自送药，赶得上天亮。')
        + '只有你上船，小满留在北岸。' + (night ? '夜班名额退还。' : '');
      default: return base;
    }
  };
  const present = (step: GuidanceStepView) => ({ ...step,
    tradeoffs: risk(step.methodId ?? '', step.tradeoffs) });
  const epilogue: NonNullable<DecisionStory['epilogue']> = [];
  const ending = rt.ending?.endingId;
  // Art keys are content-owned; an unknown node simply gets the neutral scene.
  const NODE_SCENES: Record<string, string> = { counter: 'ticket', office: 'counter', errand: 'errand', depart: 'depart' };
  let scene = rt.primaryNodeId ? NODE_SCENES[rt.primaryNodeId] : undefined;
  let end: DecisionStory['end'];
  if (ending) {
    const title = rt.ending!.title;
    const usedNight = ending === 'give' && !!night;
    const riders = ending === 'alone' ? '你渡过江，小满留在北岸。'
      : ending === 'give' && !usedNight ? '小满过了江，你留在北岸。' : '你和小满都过了江。';
    const remedy = fast ? '快艇送的药准时到了。'
      : ending === 'alone' ? '你赶在天亮前亲手送到了药。' : '药没赶上天亮前的时限。';
    end = { title, description: riders + remedy };
    // The closing picture has to show who actually boarded.
    scene = ending === 'alone' ? 'ending-alone'
      : ending === 'give' && !usedNight ? 'ending-stay' : 'ending-two';
    // The office board always spends exactly its accepted slots, so the errand
    // and depart decisions sit at fixed offsets after the counter decision.
    const officeAccepted = at('office')?.counters.accepted ?? 2;
    const errandVersion = 1 + officeAccepted + 1;
    const departVersion = errandVersion + 1;
    if (known('duty')) epilogue.push({ body: role === 'clerk'
      ? '你具结调过底账，明早得出庭说明，接不了早班。'
      : usedNight ? '你能上船，是因为封簿前接了夜班。现在你得整夜守在舱里。'
        : '你没有用值夜名额，船上把这个位置留给了别人。',
      decision: known('duty')!.knownAtStateVersion,
      label: role === 'clerk' ? '具结调底账' : '接下夜班', kind: 'detail' });
    if (ending === 'public') epilogue.push({ body:
      '你交出了底联。阿苇停工等候听审，你也得出席。' +
      (pledged?.status === 'broken' ? '她不再信你，也不再替你私下作证。' : ''),
      decision: departVersion, label: '当堂正名', kind: 'promise' });
    else if (pledged?.status === 'fulfilled') epilogue.push({
      body: '你守住了保密的承诺，阿苇不在听审名单上。', decision: pledged.createdAtVersion,
      label: '答应为阿苇保密', kind: 'promise' });
    else epilogue.push({body:'没有人念出阿苇的名字。', kind:'promise'});
    if (filed) {
      const queue = known('signatures');
      const registry = [queue ? '你收来的联署交进印房，全渡口的票都要重查。' : '印房给你留了个人受理凭据。',
        known('receipt') && !proof ? '待查回执换来明早优先复查。' : '',
        known('refusal') ? '拒查申诉也登记在册。' : ''].join('');
      epilogue.push({ body: registry, decision: errandVersion, label: '托她去印房递状', kind: 'detail' });
    } else if (known('signatures')) epilogue.push({body:'你让阿苇先送药，联署留在兜里，没赶上复查。',
      decision: errandVersion, label: '托她先送药', kind: 'detail'});
    epilogue.push({ body: fast ? '阿苇赶上快艇，药比人先到。'
      : ending === 'alone' ? '你留下小满，换来了亲手准时送药的机会。'
        : '阿苇错过快艇，你也没能赶在天亮前把药送到。',
      decision: fast ? errandVersion : ending === 'alone' ? departVersion : errandVersion,
      label: fast ? '托她先送药' : ending === 'alone' ? '独自过江' : '托她去印房递状', kind: 'outcome' });
  }
  return {
    present,
    story: {
      total: 5, clues,
      identity: { role, talent: skills.join('、'),
        attributes: `体魄 ${stats.physique}，敏捷 ${stats.agility}，洞察 ${stats.insight}，知识 ${stats.knowledge}，意志 ${stats.willpower}，社交 ${stats.social}` },
      ...(rt.primaryNodeId === 'office' ? { remaining,
        ...(remaining === 1 ? { objective:'最后一个号，交给谁？',
          opening: known('receipt') ? '隔壁还可以凭回执补抄，或者改办另一件事。' : '柜员已经开始收拾印章。' } : {}) } : {}),
      ...(pledged ? { promise: pledged.status === 'open' ? '你答应了替阿苇保密'
        : pledged.status === 'broken' ? '失信：阿苇的名字被公开' : '守约：阿苇的姓名保密' } : {}),
      // The counter board states the request inside its pressure line; naming
      // the speaker and the line lets the screen give the words the room they
      // deserve instead of leaving them as one small sentence.
      ...(rt.primaryNodeId === 'counter' ? { line: { speaker: '阿苇', text: '你肯替我保密，我就把私印借给你。' } } : {}),
      ...(end ? { end,epilogue } : {}),
      ...(scene ? { scene } : {}),
    },
  };
}
