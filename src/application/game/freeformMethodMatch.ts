/** Loose lexical hits are ordering hints only. They never authorize a move. */
import type { MethodTemplateV1 } from '../../domain/situations/types';

export interface FreeformMethodMatch {
  index: number;
  confidence: 'exact' | 'title' | 'keyword';
}

function normalize(text: string): string {
  return text.replace(/[\s，。！？、；：,.!?;:'"「」『』（）()]/g, '').toLowerCase();
}

function longestCommonRun(a: string, b: string): number {
  let best = 0;
  for (let i = 0; i < a.length; i += 1) {
    for (let j = 0; j < b.length; j += 1) {
      let run = 0;
      while (i + run < a.length && j + run < b.length && a[i + run] === b[j + run]) run += 1;
      if (run > best) best = run;
    }
  }
  return best;
}

export function matchFreeformIntentToMethod(input: {
  intent: string;
  methods: readonly MethodTemplateV1[];
}): FreeformMethodMatch | null {
  const intent = normalize(input.intent);
  if (intent.length < 2) return null;
  const exact: number[] = [];
  const title: number[] = [];
  for (const [index, method] of input.methods.entries()) {
    if (intent === normalize(method.firstStep.intent)) exact.push(index);
    const titleNorm = normalize(method.title);
    if (titleNorm.length >= 2 && intent.includes(titleNorm)) title.push(index);
  }
  if (exact.length === 1) return { index: exact[0]!, confidence: 'exact' };
  if (title.length === 1) return { index: title[0]!, confidence: 'title' };
  if (title.length > 1) return null; // ambiguous naming across methods — never guess
  // Distinctive keyword: a ≥4-char run shared with one method and with no other.
  let keywordBest: { index: number; run: number } | null = null;
  let tie = false;
  for (const [index, method] of input.methods.entries()) {
    const run = Math.max(longestCommonRun(intent, normalize(method.title)),
      longestCommonRun(intent, normalize(method.goal)));
    if (run < 4) continue;
    if (!keywordBest || run > keywordBest.run) { keywordBest = { index, run }; tie = false; }
    else if (run === keywordBest.run) tie = true;
  }
  if (keywordBest && !tie) return { index: keywordBest.index, confidence: 'keyword' };
  return null;
}

export interface IntentOption {
  title: string;
  firstStepIntent: string;
  rationale?: string;
}

export function canonicalIntent(text: string): string {
  return text.replace(/[\s，。！、,.!；;：:]/g, '');
}

/** A question, qualifier or alternative changes the act, not its spelling. */
export function needsConfirmation(intent: string, moves: readonly IntentOption[]): boolean {
  const key = canonicalIntent(intent);
  if (!key || !moves.length) return false;
  const same = moves.filter(move => canonicalIntent(move.firstStepIntent) === key);
  if (same.length > 1) return true;
  if (same.length === 1) {
    return /[?？]|是否|能否|可不可以|能不能|要不要|(?:吗|么|呢)$|如果|假如|要是|除非|先别|不想|不要|拒绝|并非|或者|还是说|然后再|同时还/.test(key)
      || moves.some(move => move !== same[0] && canonicalIntent(move.title) === canonicalIntent(same[0]!.title));
  }
  return rankIntentOptions(intent, moves).length > 0;
}

/** Preserve every tied option, including identical titles with different costs. */
export function rankIntentOptions<T extends IntentOption>(intent: string, moves: readonly T[]): T[] {
  const needle = normalize(intent);
  if (needle.length < 2) return [];
  return moves.map(move => {
    const title = normalize(move.title);
    const first = normalize(move.firstStepIntent);
    const score = first === needle ? Infinity : title.length >= 2 && needle.includes(title)
      ? 1_000 + title.length
      : Math.max(longestCommonRun(needle, title), longestCommonRun(needle, first),
        longestCommonRun(needle, normalize(move.rationale ?? '')));
    return { move, score };
  }).filter(hit => hit.score >= 4).sort((a, b) => b.score - a.score).map(hit => hit.move);
}
