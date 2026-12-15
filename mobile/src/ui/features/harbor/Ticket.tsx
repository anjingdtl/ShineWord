import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { typeStyle } from '../../components/typography';
import { Portrait } from './QuayInk';
import { useTheme } from '../../theme';

export function Ticket({ testID, title, detail, marker, identity, disabled, onPress }: {
  testID: string; title: string; detail: string; marker?: string; identity?: 'pilot' | 'clerk'; disabled: boolean; onPress: () => void;
}) {
  const { theme: t } = useTheme();
  return <Pressable testID={testID} accessibilityRole="button" accessibilityState={{ disabled }}
    accessibilityLabel={[title, detail].filter(Boolean).join('，')} disabled={disabled} onPress={onPress}
    style={({ pressed }) => ({ minHeight: 52, borderRadius: t.radius.lg, backgroundColor: t.bg.raised,
      borderColor: pressed ? t.accent.primary : t.border.color, borderWidth: 1,
      padding: t.space.md, gap: t.space.xs, opacity: pressed ? 0.7 : disabled ? 0.55 : 1 })}>
    <View style={{ flexDirection: 'row', alignItems:'center', gap:t.space.md }}>
      {identity && <Portrait pilot={identity === 'pilot'} />}
      <View style={{ flex:1, gap:t.space.xs }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.space.sm }}>
          <View style={{ height: 18, width: 3, backgroundColor: t.accent.primary }} />
          <Text style={[typeStyle(t,t.type.heading),{ flex: 1, color: t.onRaised.primary }]}>{title}</Text>
          {marker ? <Text style={[typeStyle(t,t.type.small),{ color: t.accentText }]}>{marker}</Text> : null}
        </View>
        {!!detail && <Text style={[typeStyle(t,t.type.small),{ color: t.onRaised.secondary }]}>{detail}</Text>}
      </View>
    </View>
  </Pressable>;
}
