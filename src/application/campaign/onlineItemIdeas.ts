/**
 * Online journal item combination hints — pure, non-authoritative.
 * Only returns steps that ALREADY exist and are `available` in the player's
 * current decision/guidance projection. Selecting items never authorizes a turn;
 * the caller brings a candidate back to the decision dock for explicit preview.
 */
import type { GuidanceStepView } from '../guidance/types';
import { rankIntentOptions } from '../game/freeformMethodMatch';

export interface OnlineItemViewInput {
  itemId: string;
  name: string;
}

export interface OnlineItemIdeasInput {
  items: readonly OnlineItemViewInput[];
  selectedItemIds: readonly string[];
  steps: readonly GuidanceStepView[];
  goal?: string;
}

export interface OnlineItemIdeasResult {
  moves: GuidanceStepView[];
  intentText: string;
  contextText: string;
  note: string;
}

function coreName(name: string): string {
  const stripped = name.replace(/^.*的/u, '').trim();
  return stripped.length >= 2 ? stripped : name.trim();
}

function stepMatchesToken(step: GuidanceStepView, token: string): boolean {
  if (token.length < 2) return false;
  return (
    step.title.includes(token)
    || step.firstStepIntent.includes(token)
    || (step.tradeoffs ?? '').includes(token)
    || (step.rationale ?? '').includes(token)
  );
}

export function onlineItemIdeas(input: OnlineItemIdeasInput): OnlineItemIdeasResult {
  const owned = new Map(input.items.map(item => [item.itemId, item.name.trim()]));
  const names: string[] = [];
  for (const id of input.selectedItemIds) {
    const name = owned.get(id);
    if (name && !names.includes(name)) names.push(name);
  }
  if (!names.length) {
    return { moves: [], intentText: '', contextText: '', note: '点选一件或多件物品，看看它们能关联什么行动。' };
  }

  const contextText = names.join(' ＋ ');
  const intentText = `使用${names.join('、')}`;
  const available = input.steps.filter(s => s.availability === 'available');

  const matched = new Set<GuidanceStepView>();
  for (const step of available) {
    if (names.some(name => stepMatchesToken(step, name) || stepMatchesToken(step, coreName(name)))) {
      matched.add(step);
    }
  }
  for (const step of rankIntentOptions(intentText, available)) {
    if (matched.has(step)) continue;
    // Keep lexical rank hints only when a concrete name run is present.
    if (names.some(name => stepMatchesToken(step, name) || stepMatchesToken(step, coreName(name)))) {
      matched.add(step);
    }
  }
  // Preserve deterministic projection order.
  const moves = available.filter(s => matched.has(s));

  const note = moves.length
    ? '这些物品与下面的当前办法相关。带回后先看代价再决定，手记内不会提交。'
    : '没有直接匹配的建议卡。可以带回为自写打算预览，或换一件物品组合。';
  return { moves, intentText, contextText, note };
}

export interface OnlineItemBringBack {
  step?: GuidanceStepView;
  intentText: string;
  contextText: string;
  itemIds: readonly string[];
}
