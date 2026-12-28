import type { RollGrade } from '../../domain/rules/types';
import type { GameStateSnapshot } from '../../domain/state/types';
import type { ActionContract } from '../../domain/turns/types';

export interface StoryEntryInput {
  turnId: string;
  narrativeText: string | null;
  narrativeStatus: string | null;
  outcomeGrade: RollGrade;
  action?: (Pick<ActionContract, 'actorId' | 'actionType' | 'intent'> & { targetId?: string | null; skillId?: string | null }) | null;
  /** Skill display names keyed by skill entry_id from world package_entries. */
  skillNames?: Readonly<Record<string, string>>;
  beforeState?: GameStateSnapshot | null;
  afterState?: GameStateSnapshot | null;
}

export interface StoryEntry {
  /** Internal list key only; never render in the story body. */
  turnId: string;
  text: string;
  grade: RollGrade;
  mechanicalOnly: boolean;
  choice?: string;
  result?: string;
  resultDetails?: string;
}

const PLAYER_ACTIONS = new Set([
  'observe', 'interact', 'talk', 'move', 'skill_check', 'ability',
  'short_rest', 'long_rest', 'train', 'attack', 'guard', 'retreat', 'rescue', 'dash', 'encounter_begin',
]);

const GRADE_LABELS: Readonly<Record<string, string>> = {
  full_success: '大成功', success: '成功', failure: '未能成功', severe_failure: '遭遇挫折',
};

function clockSeconds(state: GameStateSnapshot | null | undefined): number | undefined {
  const value = state?.clockSeconds ?? (state?.clockMinutes !== undefined ? state.clockMinutes * 60 : undefined);
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function duration(seconds: number): string {
  if (seconds % 3600 === 0) return `${seconds / 3600} 小时`;
  if (seconds % 60 === 0) return `${seconds / 60} 分钟`;
  return `${Math.floor(seconds / 60)} 分 ${seconds % 60} 秒`;
}

/** Only the player's own persisted changes, never contract promises or NPC reasoning. */
function stripRationale(text: string): string {
  return text.replace(/[。．.]?\s*依据[：:][\s\S]*$/u, '').trim();
}

function actorDisplayName(
  actorId: string,
  before: GameStateSnapshot | null | undefined,
  after: GameStateSnapshot | null | undefined,
): string {
  for (const state of [before, after]) {
    const cards = Array.isArray(state?.cards) ? state!.cards! : [];
    const hit = cards.find(entry => entry && entry.actorId === actorId
      && entry.card && typeof (entry.card as { name?: unknown }).name === 'string'
      && ((entry.card as { name: string }).name).trim().length > 0);
    if (hit) return (hit.card as { name: string }).name.trim();
    const stActor = state?.actors?.[actorId] as { name?: unknown } | undefined;
    if (stActor && typeof stActor.name === 'string' && stActor.name.trim()) return stActor.name.trim();
  }
  if (actorId === 'actor-player' || actorId === 'pc' || actorId.includes('player')) return '你';
  // Never leak internal IDs; keep short readable Chinese names if directly given.
  if (/[一-鿿]/.test(actorId) && !/^(actor|tpl|npc|skill)-/.test(actorId) && actorId.length <= 16) return actorId;
  return '角色';
}

function skillDisplayName(skillId: string | undefined, skillNames?: Readonly<Record<string, string>>): string | undefined {
  if (!skillId) return undefined;
  const name = skillNames?.[skillId];
  return typeof name === 'string' && name.trim() ? name.trim() : undefined;
}

function sanitizeDisplayTokens(
  text: string,
  before: GameStateSnapshot | null | undefined,
  after: GameStateSnapshot | null | undefined,
  skillNames?: Readonly<Record<string, string>>,
): string {
  return text
    .replace(/\b(?:actor|tpl)-[a-zA-Z0-9_.-]+/g, token => actorDisplayName(token, before, after))
    .replace(/\bskill-[a-zA-Z0-9_.-]+/g, token => skillDisplayName(token, skillNames) ?? '招式')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function projectActionFeedback(input: StoryEntryInput): Pick<StoryEntry, 'choice' | 'result' | 'resultDetails'> {
  const rawCards = input.beforeState?.cards ?? input.afterState?.cards;
  const cards = Array.isArray(rawCards) ? rawCards : [];
  const player = cards.find(entry => entry
    && typeof entry === 'object'
    && typeof entry.actorId === 'string'
    && entry.card
    && (entry.card as { controller?: string } | null)?.controller === 'player');
  const action = input.action;
  if (!player || !action || action.actorId !== player.actorId || !PLAYER_ACTIONS.has(action.actionType)) return {};

  let choice = '';
  let attackTargetId: string | undefined;
  let attackTargetName = '';
  if (action.actionType === 'short_rest') choice = '原地短休';
  else if (action.actionType === 'long_rest') choice = '进行长休';
  else if (action.actionType === 'train') choice = '进行技能训练';
  else if (action.actionType === 'encounter_begin') choice = '进入冲突';
  else if (action.actionType === 'attack') {
    const m = action.intent?.match(/^\S+\s+attacks\s+(\S+?)(?:\s+with\s+(\S+))?\s*$/) ?? null;
    attackTargetId = (typeof action.targetId === 'string' && action.targetId ? action.targetId : m?.[1]) || undefined;
    const skillId = (typeof action.skillId === 'string' && action.skillId ? action.skillId : m?.[2]) || undefined;
    attackTargetName = attackTargetId ? actorDisplayName(attackTargetId, input.beforeState, input.afterState) : '对手';
    const actorName = actorDisplayName(action.actorId, input.beforeState, input.afterState);
    const skillName = skillDisplayName(skillId, input.skillNames);
    choice = skillName ? `${actorName} 用${skillName}攻击 ${attackTargetName}` : `${actorName} 攻击 ${attackTargetName}`;
  } else if (action.actionType === 'guard') {
    choice = '保持戒备';
  } else if (action.actionType === 'retreat') {
    choice = '撤离冲突';
  } else if (action.actionType === 'rescue') {
    const m = stripRationale(action.intent ?? '').match(/援救\s*([^\s。，]+)/);
    const targetRaw = m?.[1];
    const targetName = targetRaw ? actorDisplayName(targetRaw, input.beforeState, input.afterState) : '';
    choice = targetName ? `援救 ${targetName}` : sanitizeDisplayTokens(stripRationale(action.intent ?? ''), input.beforeState, input.afterState, input.skillNames);
  } else if (action.actionType === 'move' || action.actionType === 'dash') {
    const verb = action.actionType === 'dash' ? '疾行' : '移动';
    const m = stripRationale(action.intent ?? '').match(/(?:移动到|移动至|疾行到|疾行至)\s*([^\s。，]+)/);
    choice = m?.[1] ? `${verb}至 ${m[1]}` : sanitizeDisplayTokens(stripRationale(action.intent ?? ''), input.beforeState, input.afterState, input.skillNames);
  } else if (typeof action.intent === 'string') {
    choice = sanitizeDisplayTokens(stripRationale(action.intent.trim()), input.beforeState, input.afterState, input.skillNames);
  }
  if (!choice) return {};

  const succeeded = input.outcomeGrade === 'full_success' || input.outcomeGrade === 'success';
  const resting = action.actionType === 'short_rest' || action.actionType === 'long_rest';
  const result = action.actionType === 'attack'
    ? (succeeded ? (input.outcomeGrade === 'full_success' ? '攻击充分命中' : '攻击命中') : '攻击未命中')
    : succeeded && resting ? '休整完成'
      : succeeded && action.actionType === 'train' ? '训练完成'
        : GRADE_LABELS[input.outcomeGrade] ?? '行动完成';
  const details: string[] = [];
  if (action.actionType === 'attack' && attackTargetId) {
    const beforeHp = input.beforeState?.actors?.[attackTargetId]?.resources?.hp;
    const afterHp = input.afterState?.actors?.[attackTargetId]?.resources?.hp;
    if (typeof beforeHp === 'number' && typeof afterHp === 'number' && Number.isFinite(beforeHp) && Number.isFinite(afterHp)) {
      const lost = beforeHp - afterHp;
      details.push(lost > 0
        ? `${attackTargetName} 气血 −${lost}（${beforeHp}→${afterHp}）`
        : `${attackTargetName} 气血未减少（${beforeHp}）`);
    }
  }
  const beforeClock = clockSeconds(input.beforeState);
  const afterClock = clockSeconds(input.afterState);
  if (beforeClock !== undefined && afterClock !== undefined && afterClock > beforeClock) {
    details.push(`耗时 ${duration(afterClock - beforeClock)}`);
  }
  const before = input.beforeState?.actors?.[player.actorId];
  const after = input.afterState?.actors?.[player.actorId];
  for (const [resourceId, name] of [['stamina', '体力'], ['hp', '生命']] as const) {
    const previous = before?.resources?.[resourceId];
    const current = after?.resources?.[resourceId];
    if (typeof previous !== 'number' || typeof current !== 'number'
      || !Number.isFinite(previous) || !Number.isFinite(current)) continue;
    const delta = current - previous;
    if (delta > 0) details.push(`${name}恢复 ${delta} 点`);
    else if (delta < 0) details.push(`${name}消耗 ${-delta} 点`);
    else if (resting && resourceId === 'stamina') details.push(`${name}保持 ${current} 点`);
  }
  if (before && after && before.locationId !== after.locationId) details.push('抵达新的地点');
  if (after?.lifeStatus !== before?.lifeStatus) {
    if (after?.lifeStatus === 'critical') details.push('你已陷入濒危');
    else if (after?.lifeStatus === 'dead') details.push('你的旅程走到了终点');
  }
  return { choice, result, ...(details.length ? { resultDetails: details.join(' · ') } : {}) };
}

/**
 * Only committed narration is story prose. Action feedback uses the player's
 * frozen choice and actual before/after snapshots. Raw public summaries,
 * effect strings, NPC rationale and internal setup turns never become prose.
 */
export function projectStoryEntry(input: StoryEntryInput): StoryEntry {
  const narrative = input.narrativeStatus === 'Committed' && typeof input.narrativeText === 'string'
    ? input.narrativeText.trim()
    : '';
  return {
    turnId: input.turnId,
    text: narrative,
    grade: input.outcomeGrade,
    mechanicalOnly: narrative.length === 0,
    ...projectActionFeedback(input),
  };
}
