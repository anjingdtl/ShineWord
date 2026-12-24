import type { EncounterView } from '../../../../runtime';

const PORTRAIT_POOL_SIZE = 10;
const PARTY_SLOTS = [0, 2, 5, 6, 9, 4, 1, 7, 8, 3] as const;
const HOSTILE_SLOTS = [3, 1, 8, 7, 4, 9, 6, 5, 2, 0] as const;

function stableHash(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * Deterministic collision-free portrait slot assignment for an active encounter.
 * Sorts actors stably by actorId, separates party and hostile preferred slots,
 * and avoids repeating any slot while there are unused indices in 0..9.
 */
export function actorPortraitSlots(
  actors: ReadonlyArray<Pick<EncounterView['actors'][number], 'actorId' | 'name' | 'side'>>,
  playerSlot?: number,
): Record<string, number> {
  const used = new Set<number>();
  const slots: Record<string, number> = {};
  const allies = actors
    .filter((actor) => actor.side !== 'hostile')
    .sort((a, b) => {
      if (a.actorId === 'actor-player' && b.actorId !== 'actor-player') return -1;
      if (b.actorId === 'actor-player' && a.actorId !== 'actor-player') return 1;
      return a.actorId.localeCompare(b.actorId);
    });
  const hostiles = actors
    .filter((actor) => actor.side === 'hostile')
    .sort((a, b) => a.actorId.localeCompare(b.actorId));

  const pick = (order: readonly number[], seed: string, preferred?: number): number => {
    if (preferred != null && Number.isInteger(preferred)) {
      const normalized = ((preferred % PORTRAIT_POOL_SIZE) + PORTRAIT_POOL_SIZE) % PORTRAIT_POOL_SIZE;
      if (!used.has(normalized)) {
        used.add(normalized);
        return normalized;
      }
    }
    const start = stableHash(seed) % order.length;
    for (let offset = 0; offset < order.length; offset += 1) {
      const candidate = order[(start + offset) % order.length]!;
      if (!used.has(candidate)) {
        used.add(candidate);
        return candidate;
      }
    }
    return order[start]!;
  };

  for (const actor of allies) {
    const preferred = actor.actorId === 'actor-player' ? playerSlot : undefined;
    slots[actor.actorId] = pick(PARTY_SLOTS, `${actor.actorId}:${actor.name ?? ''}`, preferred);
  }
  for (const actor of hostiles) {
    slots[actor.actorId] = pick(HOSTILE_SLOTS, `${actor.actorId}:${actor.name ?? ''}`);
  }
  return slots;
}

export function boardState(view: EncounterView, selected?: string, playerSlot?: number) {
  const player = view.actors.find((a) => a.actorId === view.currentActorId);
  const source = view.zones.find((z) => z.zoneId === player?.zoneId);
  const ready =
    view.status === 'active' &&
    view.currentActorIsPlayer &&
    !!player &&
    player.hp > 0 &&
    !player.conditions.includes('disabled');
  const enemies = view.actors.filter((a) => a.side === 'hostile' && a.hp > 0);
  const portraitSlots = actorPortraitSlots(view.actors, playerSlot);
  return {
    target: enemies.find((a) => a.actorId === selected) ?? enemies[0] ?? null,
    portraitSlots,
    tiles: view.zones.map((zone) => ({
      zone,
      occupants: view.actors.filter((a) => a.zoneId === zone.zoneId),
      reachable: ready && source?.zoneId !== zone.zoneId && !!source?.exits.includes(zone.zoneId),
    })),
  };
}

export function damageSince(before: EncounterView | null, after: EncounterView) {
  if (!before || before.encounterId !== after.encounterId || after.stateVersion <= before.stateVersion) return [];
  return after.actors.flatMap((a) => {
    const lost = (before.actors.find((b) => b.actorId === a.actorId)?.hp ?? a.hp) - a.hp;
    return lost > 0 ? [{ actorId: a.actorId, name: a.name, lost }] : [];
  });
}
