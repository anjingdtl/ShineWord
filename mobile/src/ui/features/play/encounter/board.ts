import type { EncounterView } from '../../../../runtime';

export function boardState(view: EncounterView, selected?: string) {
  const player = view.actors.find((a) => a.actorId === view.currentActorId);
  const source = view.zones.find((z) => z.zoneId === player?.zoneId);
  const ready =
    view.status === 'active' &&
    view.currentActorIsPlayer &&
    !!player &&
    player.hp > 0 &&
    !player.conditions.includes('disabled');
  const enemies = view.actors.filter((a) => a.side === 'hostile' && a.hp > 0);
  return {
    target: enemies.find((a) => a.actorId === selected) ?? enemies[0] ?? null,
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
