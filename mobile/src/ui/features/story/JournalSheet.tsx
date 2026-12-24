import React from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useSharedValue, useAnimatedStyle, withTiming, FadeInDown } from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../theme';
import { usePerformance } from '../harbor/QuayResponse';

export function JournalSheet({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  const { theme: t } = useTheme();
  const { width, height } = useWindowDimensions();
  const inset = useSafeAreaInsets();
  const { scale } = usePerformance();
  const y = useSharedValue(0);
  const wide = width >= 680;
  const drag = Gesture.Pan()
    .runOnJS(true)
    .onUpdate((e) => {
      if (scale) y.value = Math.max(0, e.translationY);
    })
    .onEnd((e) => {
      if (e.translationY > 64 || e.velocityY > 650) onClose();
    })
    .onFinalize(() => {
      y.value = withTiming(0, { duration: 160 * scale });
    });
  const offset = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return (
    <View accessibilityViewIsModal style={StyleSheet.absoluteFill} testID="journal-sheet">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="关闭手记"
        onPress={onClose}
        style={[StyleSheet.absoluteFill, { backgroundColor: t.bg.sunken, opacity: 0.58 }]}
      />
      <Animated.View
        entering={scale ? FadeInDown.duration(200 * scale) : undefined}
        style={[
          {
            position: 'absolute',
            right: 0,
            bottom: 0,
            width: wide ? Math.min(480, width * 0.55) : width,
            height: wide ? height - inset.top : height * 0.7,
            paddingBottom: inset.bottom,
            backgroundColor: t.bg.base,
            borderTopWidth: 2,
            borderColor: t.accentOnBase,
          },
          offset,
        ]}
      >
        <GestureDetector gesture={drag}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="收起手记"
            onPress={onClose}
            style={{ height: 48, justifyContent: 'center', alignItems: 'center' }}
          >
            <View style={{ width: 48, height: 4, borderRadius: 2, backgroundColor: t.text.secondary }} />
          </Pressable>
        </GestureDetector>
        {children}
      </Animated.View>
    </View>
  );
}
