import React from 'react';
import { Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { useTheme } from '../../../theme';
import { typeStyle } from '../../../components/typography';
import type { PlayController } from '../hooks/usePlayController';
import { CombatantCard } from './CombatantCard';
import { boardState } from './board';

export function ZoneTrack({
  controller: c,
  onZone,
  onInfo,
  playerSlot,
}: {
  controller: PlayController;
  onZone: (id: string) => void;
  onInfo: (id: string) => void;
  playerSlot?: number;
}) {
  const { theme: t } = useTheme();
  const { fontScale } = useWindowDimensions();
  const view = c.encounter!;
  const { tiles, portraitSlots } = boardState(view, c.combat.target?.actorId, playerSlot);
  const surface = t.battle.zoneSurface;
  const tileWidth = fontScale >= 1.6 ? 216 : 172;
  return (
    <ScrollView horizontal contentContainerStyle={{ gap: 6, paddingHorizontal: 8, alignItems: 'flex-start' }}>
      {tiles.map(({ zone, occupants, reachable }) => {
        const movable = c.combat.movementOptions.some((x) => x.zone.zoneId === zone.zoneId);
        const enabled = movable || (reachable && c.combat.dashZones.some((x) => x.zoneId === zone.zoneId));
        return (
          <View
            key={zone.zoneId}
            style={{
              width: tileWidth,
              padding: 6,
              backgroundColor: t.bg.raised,
              borderWidth: t.effects.cardBorderWidth,
              borderColor: enabled ? t.accent.primary : t.stage.outline,
              borderStyle: enabled && surface !== 'comic_panel' ? 'dashed' : 'solid',
              borderRadius: t.radius.md,
            }}
          >
            <Pressable
              testID={'zone-' + zone.zoneId}
              accessibilityRole="button"
              disabled={!enabled || c.busy}
              onPress={() => onZone(zone.zoneId)}
              style={{
                minHeight: 48,
                justifyContent: 'center',
                borderBottomWidth: surface === 'parchment_board' ? 2 : 1,
                borderColor: t.stage.outline,
                paddingBottom: 4,
              }}
            >
              <Text style={[typeStyle(t, t.type.note), { color: t.accentText, fontWeight: '800' }]}>
                {enabled ? '可移 → ' : ''}
                {zone.zoneId}
              </Text>
              <Text style={[typeStyle(t, t.type.note), { color: t.onRaised.secondary }]}>
                通往 {zone.exits.join(' · ') || '无'}
              </Text>
            </Pressable>
            {occupants.map((a) => (
              <CombatantCard
                key={a.actorId}
                actor={a}
                slot={portraitSlots[a.actorId]}
                locked={c.combat.target?.actorId === a.actorId}
                onSelect={() => (a.side === 'hostile' && a.hp > 0 ? c.lockTarget(a.actorId) : onInfo(a.actorId))}
                onInfo={() => onInfo(a.actorId)}
                lost={c.hits.find((h) => h.actorId === a.actorId)?.lost}
              />
            ))}
          </View>
        );
      })}
    </ScrollView>
  );
}
