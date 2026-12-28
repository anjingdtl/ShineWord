import React from 'react';
import { ScrollView, View } from 'react-native';
import { InitiativeStrip } from './InitiativeStrip';
import { ZoneTrack } from './ZoneTrack';
import type { PlayController } from '../hooks/usePlayController';

export function EncounterHud({
  controller,
  onZone,
  onSelectActor,
  playerSlot,
  maxHeight,
  flow,
}: {
  controller: PlayController;
  onZone: (id: string) => void;
  onSelectActor: (id: string) => void;
  playerSlot?: number;
  maxHeight?: number;
  flow?: boolean;
}) {
  if (!controller.encounter) return null;
  const content = (
    <>
      <InitiativeStrip encounter={controller.encounter} playerSlot={playerSlot} />
      <ZoneTrack controller={controller} onInfo={onSelectActor} onZone={onZone} playerSlot={playerSlot} />
    </>
  );
  if (flow) {
    return (
      <View testID="battle-board" style={{ gap: 4, paddingBottom: 6 }}>
        {content}
      </View>
    );
  }
  return (
    <ScrollView
      testID="battle-board"
      style={{ ...(maxHeight !== undefined ? { maxHeight } : {}), flexShrink: 1, minHeight: 0 }}
      contentContainerStyle={{ gap: 4, paddingBottom: 6 }}
      nestedScrollEnabled
    >
      {content}
    </ScrollView>
  );
}
