import type { ContentEntry } from '../../../domain/content/types';
import type { CampaignEffectSpec as Effect } from '../../../domain/campaignPlan/types';
import type {
  CampaignPlanCandidateModelV1 as Model, ConditionTemplateNode as Condition,
  FirstSituationSpec as Board, MethodSpec, OutcomeTemplateSpec as Outcome,
} from '../../campaignPlan/candidateModel';

export type HarborRole = 'clerk' | 'pilot';
export const roles = {
  clerk: { name: '账房', description: '擅长查账。愿意签下自己的名字，就能核实票据。' },
  pilot: { name: '渡工', description: '熟悉船上的规矩。愿意替人值夜，可以换一个帮工位。' },
};
export const location = '雾津北岸';
export const actor = 'tpl-awei';
export const skill = 'skill-observation';
export const provenance = { kind: 'design_fill' as const, sourceFactIds: [], rationale: '雾津原创短团，非小说摘录' };
export interface AdventureBook {
  edition: string;
  source: string;
  model: Model;
  boards: readonly Board[];
}
function entry(entryId: string, kind: ContentEntry['kind'], definition: ContentEntry['definition'], dependencyIds: string[] = []): ContentEntry {
  return { entryId, kind, revision: 0, provenance: { ...provenance }, fieldProvenance: {}, visibility: 'public', dependencyIds, definition };
}
export function harborEntries(): ContentEntry[] {
  return [
    entry(skill, 'skill', { name: '观察', description: '在灯下核对票据与页码', attribute: 'insight',
      allowUntrained: true, powerTier: 'ordinary', usage: 'knowledge' }),
    entry('skill-accounts', 'skill', { name: '核账', description: '签名核实底账', attribute: 'knowledge',
      allowUntrained: false, powerTier: 'ordinary', usage: 'knowledge' }),
    entry('skill-ferry', 'skill', { name: '船务', description: '值夜与调班', attribute: 'agility',
      allowUntrained: false, powerTier: 'ordinary', usage: 'knowledge' }),
    entry(actor, 'actor_template', {
      name: '阿苇', category: 'human', description: '渡口抄票人，手上总有一抹蓝墨水。',
      attributes: { physique: 2, agility: 2, insight: 2, knowledge: 2, willpower: 2, social: 2 },
      skills: {}, hp: 8, stamina: 6, defense: 2, attacks: [], abilities: [], startingItems: [],
      behavior: { goal: '帮孩子回到南岸，不被停工', retreatThreshold: 0.2, morale: 'steady' },
      lootPolicy: '无', threat: { damage: 0, durability: 1, actions: 1, control: 0, environment: 0 },
    }),
    entry('scene-quay', 'scene', { name: location, description: '末班渡船靠着北岸。雨水沿着票亭的铁皮檐滴落。',
      locationId: location, zones: [{ zoneId: 'pier', name: '检票棚', cover: false, exits: [] }],
      actors: [actor], visibleItems: [], hazards: [], clues: [] }, [actor]),
  ];
}
export const counter = (counterId: string, situationId = 'self'): Effect =>
  ({ template: 'situation_counter', situationId, counterId, delta: 1 });
export const count = (situationId: string, counterId: string, minimum = 1): Condition =>
  ({ kind: 'counter_at_least', situationId, counterId, minimum });
export const succeeds = (nodeId: string): Condition => ({ kind: 'node_succeeded', nodeId });
export const all = (...of: Condition[]): Condition => ({ kind: 'all', of });
export const result = (resultFact: string, ...effects: Effect[]): Outcome => ({ resultFact, effects });
export function move(methodId: string, title: string, tradeoffs: string, success: Outcome, options: {
  failure?: Outcome; severe?: Outcome; condition?: Condition; intent?: string; full?: Outcome;
} = {}): MethodSpec {
  const intent = options.intent ?? title;
  return { methodId, title, goal: intent, tradeoffs, preparation: '无',
    firstStep: options.failure ? { intent, actionKind: 'skill_check', skillId: skill } : { intent, actionKind: 'interact' },
    requires: { ...(options.failure ? { skillId: skill, minRank: 'novice' as const } : {}),
      ...(options.condition ? { condition: options.condition } : {}) },
    difficultyPolicy: { kind: 'fixed', band: 'normal' }, evidencePolicy: { kind: 'fixed', evidenceIds: [] }, evidenceAllowlist: [],
    outcomes: { full_success: options.full ?? success, success,
      failure: options.failure ?? result('此事没办成。'), severe_failure: options.severe ?? options.failure ?? result('事情被打断了。') } };
}
export function board(situationTitle: string, summary: string, pressureDescription: string,
  methods: readonly MethodSpec[]): Board {
  return { situationTitle, summary, pressureDescription, gmBrief: '只描述当前决定已经产生的事实。',
    signs: [{ text: pressureDescription }], methods };
}
export function book(edition: string, source: string, proposal: Model['proposal'],
  scenes: ReadonlyArray<[id: string, objective: string, board: Board, completion: Condition]>,
  endings: Model['endings'], extras: Partial<Pick<Model, 'clues' | 'consequences'>> = {}): AdventureBook {
  const boards = scenes.map(row => row[2]);
  return { edition, source, boards, model: {
    modelVersion: 'campaign-plan-model-1', proposal, firstSituation: boards[0]!, rewards: [], consequences: [], ...extras, endings,
    stages: scenes.map(([nodeId, publicObjective, stage, completion], i) => ({
      nodeId, role: 'main', title: stage.situationTitle, publicObjective, gmPurpose: '由玩家选择决定后续安排。',
      coverage: 'concrete', activation: i ? succeeds(scenes[i-1]![0]) : null, completion,
      failure: null, cancellation: null, dependsOn: i ? [scenes[i-1]![0]] : [], alternatives: [],
      next: i+1 < scenes.length ? [scenes[i+1]![0]] : [], rewardPolicyRefs: [],
      consequenceRefs: i ? [] : (extras.consequences ?? []).map(c => c.consequenceId), provenance,
    })),
  } };
}
