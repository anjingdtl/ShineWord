import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useTheme } from '../../../theme';
import { typeStyle } from '../../../components/typography';
import type { EncounterView } from '../../../../runtime';
import { Portrait } from '../../story/StoryTheater';
import { actorPortraitSlots } from './board';

export function InitiativeStrip({ encounter: v, playerSlot }: { encounter: EncounterView; playerSlot?: number }) {
  const { theme: t } = useTheme();
  const slots = actorPortraitSlots(v.actors, playerSlot);
  return (
    <ScrollView horizontal contentContainerStyle={{ alignItems: 'center', gap: 8, paddingHorizontal: 8 }}>
      <Text style={[typeStyle(t, t.type.note), { color: t.accentOnBase, fontFamily: t.font.numeric }]}>第 {v.round} 轮</Text>
      {v.initiative.map((id) => {
        const actor = v.actors.find((a) => a.actorId === id);
        const active = id === v.currentActorId;
        return (
          <View
            key={id}
            accessible
            accessibilityLabel={(active ? '当前行动，' : '') + (actor?.name ?? id)}
            style={{
              borderRadius: 24,
              padding: 2,
              backgroundColor: active ? t.accent.primary : t.bg.base,
              opacity: actor?.hp ? 1 : 0.45,
            }}
          >
            <Portrait name={actor?.name ?? id} slot={slots[id]} size={active ? 36 : 26} />
          </View>
        );
      })}
    </ScrollView>
  );
}
