import type { AncillaryGuidanceInput } from '../guidance/ancillary';
import type { GuidanceStepView, GuidanceDecisionPointBinding } from '../guidance/types';
import type { CampaignPlanV1, CampaignContentArtifactV1 } from '../../domain/campaignPlan/types';
import type { GameStateSnapshot } from '../../domain/state/types';
import type { RollRecord } from '../../domain/rules/types';
import { diceCountFor, dieSidesFor } from '../../domain/rules/ruleset';
import { successProbability } from '../../domain/rules/probability';
import { rollSpecForSkill } from '../../domain/characters/card';
import { evaluateLocalCompileReadiness } from '../game/localCompileReadiness';
import { compileProposal, packageIndexes } from '../game/v2Compile';
import { canonicalJsonOf, sha256HexOf } from '../campaignPlan/hashing';
import { ticketProjection } from './ticketProjection';
import type { AuthoredBinding } from '../campaignPlan/compileAuthoredAdventure';

export type DecisionContext = AncillaryGuidanceInput & {
  local: AuthoredBinding | null;
  campaignContent: { plan: CampaignPlanV1; artifacts: CampaignContentArtifactV1[] } | null;
};
export interface MovePreview {
  step: GuidanceStepView;
  choice: { decisionPoint: GuidanceDecisionPointBinding; candidateRef: string; costHash: string };
  price: string;
  adjudication: 'fixed' | 'unresolved' | 'prepare';
  check?: { diceCount: number; dieSides: number; difficulty: number; probability: number };
  confirm: boolean;
}

/** No turn id allocation, no roll, no side effects. Cost comes from the same
 * fixed method + L1 compiler as the eventual playTurn. */
export function previewDecision(input: DecisionContext, decisionPoint: GuidanceDecisionPointBinding,
  step: GuidanceStepView): MovePreview {
  const { state, situationDefinitions, campaignContent, playerCard, entries } = input;
  const { situationId, methodId, candidateRef, firstStepIntent } = step;
  const unresolved = (adjudication: 'unresolved' | 'prepare'): MovePreview => ({
    step, choice: { decisionPoint, candidateRef, costHash: '' }, adjudication,
    price: adjudication === 'prepare' ? step.blockers?.join('；') || '还需要准备' : '待裁定', confirm: true,
  });
  if (step.availability !== 'available') return unresolved('prepare');
  const method = situationDefinitions.find(s => s.situationId === situationId)?.definition.methods.find(m => m.methodId === methodId);
  if (!method || !situationId || !methodId) return unresolved('unresolved');
  const cards = input.cards ?? [playerCard];
  const selectedMethodRef = { situationId, methodId };
  const readiness = evaluateLocalCompileReadiness({ state, playerCard, entries, cards, situationDefinitions,
    plan: campaignContent?.plan ?? null, artifacts: campaignContent?.artifacts ?? [],
    selectedMethods: [{ situationId, method }], selectedMethodRef, candidateRef, playerIntent: firstStepIntent,
    turnId: 'preview-only' });
  if (readiness.kind !== 'ready') return unresolved('unresolved');
  const { proposal, campaignBindingHash } = readiness.selection;
  const indexes = packageIndexes(entries);
  const { contract } = compileProposal({ requestedIntent: firstStepIntent, selectedMethodRef, candidateRef,
    proposal, actingCard: playerCard, cards, ...indexes, state, campaignBindingHash, methods: [method], methodSituations: [situationId] });
  let check: MovePreview['check'];
  if (contract.requiresRoll) {
    if (!contract.skillId) return unresolved('unresolved');
    const spec = rollSpecForSkill(playerCard, indexes.catalog, contract.skillId, contract.difficultyBand ?? 'normal');
    const diceCount = diceCountFor(spec.attribute, spec.situationalDiceModifier ?? 0);
    const dieSides = dieSidesFor(spec.skillRank);
    check = { diceCount, dieSides, difficulty: spec.difficulty, probability: successProbability(diceCount, dieSides, spec.difficulty) };
  }
  const board = state.situations?.find(s => s.situationId === situationId);
  const price = input.local ? step.tradeoffs : method.tradeoffs;
  const confirm = !!check || !input.local || state.campaignRuntime?.primaryNodeId === 'crossing'
    || state.campaignRuntime?.primaryNodeId === 'depart'
    || (board?.counters.accepted ?? 0) === 1;
  const costHash = sha256HexOf(canonicalJsonOf({ decisionPoint, candidateRef, price, check, confirm,
    time: contract.timeCostMinutes, campaignBindingHash, effects: contract.campaignEffects, outcomes: contract.outcomes }));
  return { step, adjudication: 'fixed', choice: { decisionPoint, candidateRef, costHash }, price, check, confirm };
}

export interface DecisionStory {
  title: string;
  /** One-line dilemma, short enough for a shelf card. */
  hook: string;
  stage: string;
  objective: string;
  opening: string;
  pressure: string;
  /** The one line a character is saying right now, when the content has one. */
  line?: { speaker: string; text: string };
  role: string;
  end?: { title: string; description: string };
  clues: { title: string; description: string; key?: string }[];
  identity?: { role: 'clerk' | 'pilot'; talent: string; attributes: string };
  total: number;
  changes: string[];
  promise?: string;
  remaining?: number;
  /**
   * Stable art key for the current moment, supplied by the content's own
   * projection. The UI maps known keys to scenes and falls back to a neutral
   * one, so a new story never needs a new screen.
   */
  scene?: string;
  /**
   * `kind` drives the ending layout: `promise` and `outcome` are the two
   * causal lines the player reads first, `detail` stays in 完整经历.
   * `label` names the decision in the player's own words so the review jump
   * never has to guess from an index; `decision` is the committed state
   * version that actually produced the line.
   */
  epilogue?: { body: string; decision?: number; label?: string; kind?: 'promise' | 'outcome' | 'detail' }[];
}
export function decisionStory(input: DecisionContext, view = ticketProjection(input)): DecisionStory | undefined {
  const { campaignContent, local, state, playerCard } = input;
  if (!campaignContent || !local || !state.campaignRuntime) return undefined;
  const { plan, artifacts } = campaignContent;
  const runtime = state.campaignRuntime;
  const node = plan.nodes.find(n => n.nodeId === runtime.primaryNodeId);
  const board = input.situationDefinitions.find(s => s.situationId === node?.situationRef)?.definition;
  const end = plan.possibleEndings.find(e => e.endingId === runtime.ending?.endingId);
  const discoveries = [...(state.discoveries ?? [])].filter(d => d.actorId === playerCard.actorId);
  const clues = discoveries.flatMap(d => {
    const clue = artifacts.flatMap(a => a.clues ?? []).find(c => c.entryId === d.entryId);
    return clue ? [{ title: clue.definition.title, description: clue.definition.text }] : [];
  });
  const changes = describeChanges(state, artifacts, playerCard.actorId);
  return { title: plan.publicPitch, hook: plan.longTermGoal, stage: node?.title ?? end?.title ?? '渡口',
    objective: node?.publicObjective ?? end?.publicDescription ?? '',
    opening: board?.summary ?? '', pressure: board?.pressure.description ?? '',
    role: playerCard.name, ...(end ? { end: { title: end.title, description: end.publicDescription } } : {}),
    clues, changes, total: plan.nodes.length, ...view?.story };
}

export function describeChanges(state: GameStateSnapshot, artifacts: readonly CampaignContentArtifactV1[],
  playerId: string, turnId?: string): string[] {
  const lines: string[] = [];
  for (const discovery of state.discoveries ?? []) {
    if (discovery.actorId !== playerId || discovery.knownAtStateVersion !== state.stateVersion
      || (turnId && discovery.sourceTurnId !== turnId)) continue;
    const known = artifacts.flatMap(a => a.clues ?? []).find(c => c.entryId === discovery.entryId);
    if (known) lines.push(`得到${known.definition.title}`);
  }
  for (const promise of (state.situations ?? []).flatMap(s => s.promises)) {
    if (promise.createdAtVersion === state.stateVersion || promise.resolvedAtVersion === state.stateVersion) {
      lines.push(`${promise.status === 'open' ? '答应' : promise.status === 'broken' ? '违背承诺' : '已守约'}：${promise.description}`);
    }
  }
  if (state.campaignRuntime?.ending?.atStateVersion === state.stateVersion) lines.push(state.campaignRuntime.ending.title);
  return [...new Set(lines)].slice(0, 2);
}
export interface CommittedScene {
  turnId: string;
  version: number;
  text: string;
  dice?: RollRecord;
  changes: string[];
  next?: string;
  /** The action the player actually committed, in their own words. History
   *  names a decision by this instead of by its index. */
  label?: string;
}
