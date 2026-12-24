import React from 'react';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';
import { useTheme } from '../../theme';
import { typeStyle } from '../../components/typography';

export function ThumbActionDock({
  children,
  rail,
  reviewing,
  onReturn,
  hidden,
  editing,
  flow,
}: {
  children: React.ReactNode;
  rail?: React.ReactNode;
  reviewing?: boolean;
  onReturn?: () => void;
  hidden?: boolean;
  editing?: boolean;
  flow?: boolean;
}) {
  const { theme: t } = useTheme();
  const { height, fontScale } = useWindowDimensions();
  if (hidden) return null;
  if (reviewing)
    return (
      <Pressable
        testID="return-to-choice"
        accessibilityRole="button"
        onPress={onReturn}
        style={{ minHeight: 48, alignItems: 'center', justifyContent: 'center', backgroundColor: t.bg.raised }}
      >
        <Text style={[typeStyle(t, t.type.choice), { color: t.accentText }]}>回到当前抉择 ↓</Text>
      </Pressable>
    );
  const ratio =
    editing && height < 540
      ? 0.69
      : fontScale >= 1.6
        ? 0.54
        : fontScale >= 1.3
          ? 0.48
          : height < 700
            ? 0.42
            : height < 800
              ? 0.46
              : 0.44;
  return (
    <View
      style={{
        maxHeight: flow ? undefined : Math.floor(height * ratio),
        backgroundColor: t.bg.base,
        borderTopWidth: 1,
        borderColor: t.border.colorStrong,
      }}
    >
      {children}
      {rail ? <View style={{ paddingHorizontal: 14, paddingVertical: 4 }}>{rail}</View> : null}
    </View>
  );
}
