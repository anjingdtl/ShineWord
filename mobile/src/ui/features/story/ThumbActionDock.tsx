import React from 'react';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';
import { useTheme } from '../../theme';
import { typeStyle } from '../../components/typography';

export function computeFitScrollY(
  top: number,
  height: number,
  viewport: number,
  currentScrollY: number,
  topPad = 12,
  bottomPad = 16,
): number | null {
  if (viewport <= 0) return null;
  const bottom = top + height;
  if (height + topPad + bottomPad <= viewport) {
    if (bottom > currentScrollY + viewport - bottomPad) {
      return Math.max(0, Math.min(top - topPad, bottom - viewport + bottomPad));
    }
    if (top < currentScrollY + topPad) {
      return Math.max(0, top - topPad);
    }
    return null;
  }
  if (height <= viewport) {
    const slack = Math.floor((viewport - height) / 2);
    const target = Math.max(0, top - slack);
    return target !== currentScrollY ? target : null;
  }
  const target = Math.max(0, top - topPad);
  return target !== currentScrollY ? target : null;
}

export function dockRatio(
  height: number,
  fontScale: number,
  options: { editing?: boolean; expanded?: boolean } = {},
): number {
  if (options.editing && height < 540) return 0.69;
  if (options.expanded) {
    if (fontScale >= 1.6) return 0.62;
    if (fontScale >= 1.3) return 0.6;
    if (height < 700) return 0.52;
    return 0.58;
  }
  if (options.editing) return 0.44;
  if (fontScale >= 1.6) return 0.54;
  if (fontScale >= 1.3) return 0.48;
  if (height < 700) return 0.43;
  return 0.34;
}

export function ThumbActionDock({
  children,
  rail,
  reviewing,
  onReturn,
  hidden,
  editing,
  expanded,
  flow,
}: {
  children: React.ReactNode;
  rail?: React.ReactNode;
  reviewing?: boolean;
  onReturn?: () => void;
  hidden?: boolean;
  editing?: boolean;
  expanded?: boolean;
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
  const ratio = dockRatio(height, fontScale, { editing, expanded });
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
