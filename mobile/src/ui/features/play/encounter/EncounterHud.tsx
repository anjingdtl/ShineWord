import React from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';
import { InitiativeStrip } from './InitiativeStrip';
import { ZoneTrack } from './ZoneTrack';
import type { PlayController } from '../hooks/usePlayController';

export function EncounterHud({
  controller,
  onZone,
  onSelectActor,
  playerSlot,
}: {
  controller: PlayController;
  onZone: (id: string) => void;
  onSelectActor: (id: string) => void;
  playerSlot?: number;
}) {
  const { height } = useWindowDimensions();
  if (!controller.encounter) return null;
  return (
    <ScrollView
      testID="battle-board"
      style={{ maxHeight: Math.max(196, Math.round(height * 0.36 - 44)), overflow: 'hidden' }}
      nestedScrollEnabled
    >
      <View style={{ gap: 4, paddingBottom: 6 }}>
        <InitiativeStrip encounter={controller.encounter} playerSlot={playerSlot} />
        <ZoneTrack controller={controller} onInfo={onSelectActor} onZone={onZone} playerSlot={playerSlot} />
      </View>
    </ScrollView>
  );
}
