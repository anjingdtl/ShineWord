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
  if (options.editing) return height < 540 ? 0.62 : 0.48;
  if (options.expanded) {
    if (fontScale >= 1.3) return 0.56;
    if (height < 700) return 0.58;
    if (height < 800) return 0.54;
    return 0.5;
  }
  if (fontScale >= 1.3) return 0.48;
  if (height < 700) return 0.48;
  if (height < 800) return 0.46;
  return 0.44;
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
  seamless,
  maxHeightOverride,
}: {
  children: React.ReactNode;
  rail?: React.ReactNode;
  reviewing?: boolean;
  onReturn?: () => void;
  hidden?: boolean;
  editing?: boolean;
  expanded?: boolean;
  flow?: boolean;
  /** Omit duplicate top divider and opaque backdrop when nested seamlessly in a unified scroll view. */
  seamless?: boolean;
  maxHeightOverride?: number;
}) {
  const { theme: t } = useTheme();
  const { height, fontScale } = useWindowDimensions();
  if (hidden) return null;
  if (reviewing && !flow)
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
        maxHeight: flow ? undefined : (maxHeightOverride ?? Math.floor(height * ratio)),
        flexShrink: flow ? 0 : 0,
        backgroundColor: seamless ? 'transparent' : t.bg.base,
        borderTopWidth: seamless ? 0 : 1,
        borderColor: t.border.colorStrong,
        ...(flow ? {} : { overflow: 'hidden' as const }),
      }}
    >
      {children}
      {rail ? <View style={{ paddingHorizontal: 14, paddingVertical: 4, flexShrink: 0 }}>{rail}</View> : null}
    </View>
  );
}
