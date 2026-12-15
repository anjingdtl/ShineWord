import type { GuidanceStepView } from '../guidance/types';
import { rankIntentOptions } from '../game/freeformMethodMatch';
import type { DecisionStory } from './decisionProjection';

// Navigation, not rules. We only return already visible moves. Neither an
// object name, an inventory mark nor a text match can authorize a turn.
type Step = GuidanceStepView;
const scene: Record<string, string> = {
  pledge: '阿苇', reserve: '阿苇', inspect: '柜台', profession: '柜台',
  testify: '阿苇', petition: '排队的人', copy: '柜台', medicine: '快艇',
  appeal: '印房', private: '检票口', public: '检票口', give: '小满', alone: '渡船',
};
const links: Record<string, string[]> = {
  seal: ['inspect','copy','appeal','private'],
  proof: ['appeal','private'], receipt: ['copy','appeal'],
  refusal: ['appeal'], testimony: ['public'], signatures: ['appeal'], duty: ['give'],
};
const cues: Record<string,RegExp> = {
  pledge: /答应保密|替她保密|借私印/, reserve: /不许诺|不答应|不作保证/,
  inspect: /查票|验票|看票根|核对票根/, profession: /核账|底账|具结|值夜|夜班/,
  testify: /证词|底联|人证|找阿苇/, petition: /联署|签名/,
  copy: /补抄|回执/, medicine: /快艇|送药/, appeal: /递状|印房|申诉|联署/,
  private: /密核|私印|秘密补票/, public: /公开|当堂|当众|念出|交底联/,
  give: /让票|给小满|值夜|顶班|夜班/, alone: /独渡|独自|自己过江|亲自送/,
};
const avoids = /(?:别|不要|不想|不能|不肯|不去|拒绝|暂缓|不再|不打算)/;
const pick = (steps: readonly Step[], key: string) => steps.some(s => s.methodId === key);
const executable = (steps: readonly Step[]) => steps.filter(s => s.availability === 'available' && s.methodId);

export function adventureObjects(steps: readonly Step[]) {
  const byObject = new Map<string,Step[]>();
  for(const step of executable(steps)) {
    const name = scene[step.methodId!];
    if (name) byObject.set(name,[...byObject.get(name) ?? [], step]);
  }
  return [...byObject].map(([name,moves]) => ({ name, moves }));
}

/** Intersect only items owned by this player with the displayed candidates.
 * Asking for two unrelated errands never silently performs the first one. */
export function evidenceIdeas(story: DecisionStory, steps: readonly Step[], keys: readonly string[]) {
  const marks = new Set(story.clues.map(c=>c.key));
  const bad = { moves: [] as Step[], note: '没有能同时用上这些凭据的办法。换一件试试。' };
  if (!keys.length || keys.some(key=>!marks.has(key) || !links[key])) return bad;
  const moves = executable(steps).filter(s=>keys.every(key=>{
    if (key === 'duty' && story.identity?.role !== 'pilot') return false;
    if (key === 'seal' && s.methodId === 'profession') return story.identity?.role === 'clerk';
    return links[key]?.includes(s.methodId!);
  }));
  const sealed = marks.has('seal') && marks.has('proof');
  if(keys.includes('seal') || keys.includes('proof')) {
    if(pick(moves,'private')) return {moves,note:'私印和重号证据都在，印房已受理。现在可以补票，不公开姓名。'};
    if(pick(moves,'appeal')) return {moves,note:sealed
      ? '先让阿苇把私印和证据送到印房。这次只递状，离岸时再决定是否密核。'
      : '递状可以登记申诉，但不能凭这一件直接密核。'};
    if(moves.length) return {moves,note:'要用私印，先得拿到重号证据。这里只能先办一件。'};
  }
  if (!moves.length) {
    if(keys.length>1) return bad;
    return {moves,note:'这件凭据现在没有可办的事。仍可查看它的来历和用途。'};
  }
  return {moves,note:'选一个去处，先看代价，再决定要不要做。'};
}

export function phraseIdeas(story: DecisionStory, steps: readonly Step[], raw: string) {
  const available = executable(steps);
  const text = raw.trim().slice(0,240);
  const clauses = text.replace(/能不能|可不可以|行不行|能否/g, '').split(/[，,。；;、！？!?]|但是|然后|而是|再去/).filter(Boolean);
  const matches = (s:Step, phrase:string) => !!cues[s.methodId!]?.test(phrase)
    || rankIntentOptions(phrase,[s]).length>0;
  const eligible = available.filter(step => !clauses.some(part=>avoids.test(part) && matches(step,part)));
  const direct = rankIntentOptions(text,eligible);
  const ranked = [...new Set([...direct,...eligible.filter(step=>clauses.some(part=>matches(step,part)))])];
  const idea = (keys: string[], note: string) => ({ moves:eligible.filter(s=>keys.includes(s.methodId!)),note });
  if(/(值夜|夜班|顶班)/.test(text) && /让票|给小满/.test(text) && !avoids.test(text)) {
    if (pick(eligible,'give')) {
      const both = story.clues.some(c=>c.key==='duty') && story.identity?.role === 'pilot';
      return idea(['give'], both ? '值夜名额还在。你和小满能一起上船，但你得守整夜。'
        : '不能同时做到两件事。目前只能把票给小满，你会留在北岸。想改做这一步再点预览。');
    }
    if(pick(eligible,'profession')&&story.identity?.role === 'pilot') {
      return idea(['profession'],'可以先预约值夜。这里只办预约，离岸时再决定给谁票。');
    }
  }
  if(/联署/.test(text) && /(印房|递状)/.test(text) && pick(eligible,'appeal')) {
    const have = story.clues.some(c=>c.key==='signatures');
    return idea(['appeal'],have ? '联署与证人底联是两件事。递交联署不会公开证人的姓名。'
      : '你手里没有联署。这次只能递交个人申诉，不会公开姓名。');
  }
  if(/(当众|公开|念出)/.test(text) && pick(eligible,'public')) {
    return idea(['public'],'这是具名作证。你可以先了解后果，不必交出去。');
  }
  if (!ranked.length) return { moves:eligible, note:/等|延|缓/.test(text)
    ? '渡船不能延后。你可以另选眼下能做的事，也可以改写想法。'
    : '这里还做不到这件事。以下只是别的办法，不会替你行动。' };
  return {moves:ranked,note:'只列出现在办得到的事。选一项看代价，不会连做几件。'};
}
