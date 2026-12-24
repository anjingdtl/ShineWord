import React from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';
import { InitiativeStrip } from './InitiativeStrip';
import { ZoneTrack } from './ZoneTrack';
import type { PlayController } from '../hooks/usePlayController';

export function EncounterHud({
  controller,
  onZone,
  onSelectActor,
}: {
  controller: PlayController;
  onZone: (id: string) => void;
  onSelectActor: (id: string) => void;
}) {
  const { height } = useWindowDimensions();
  if (!controller.encounter) return null;
  return (
    <ScrollView testID="battle-board" style={{ maxHeight: Math.max(120, height * 0.34 - 54) }} nestedScrollEnabled>
      <View style={{ gap: 4, paddingBottom: 5 }}>
        <InitiativeStrip encounter={controller.encounter} />
        <ZoneTrack controller={controller} onInfo={onSelectActor} onZone={onZone} />
      </View>
    </ScrollView>
  );
}
