import React, { useEffect, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import { useTheme } from '../../theme';
import { usePerformance } from '../harbor/QuayResponse';

/** Two identical strips share a clock. The join is invisible at the loop boundary. */
export function StageParticles({ paused = false, height }: { paused?: boolean; height: number }) {
  const {
    theme: { stage },
  } = useTheme();
  const { scale } = usePerformance();
  const [active, setActive] = useState(AppState.currentState === 'active');
  const phase = useSharedValue(0);
  const moving = active && !paused && scale > 0;
  const rain = stage.particleKind === 'rain',
    speed = stage.particleKind === 'speed_dots';
  const falling = rain || speed;
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setActive(s === 'active'));
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (moving) {
      phase.value = 0;
      phase.value = withRepeat(
        withTiming(1, { duration: rain ? 1350 : speed ? 840 : 6400, easing: Easing.linear }),
        -1,
      );
    }
    return () => cancelAnimation(phase);
  }, [moving, phase, rain, speed]);
  const style = useAnimatedStyle(() => ({
    transform: [
      { translateY: (falling ? phase.value - 1 : -phase.value) * height },
      { translateX: Math.sin(phase.value * Math.PI * 2) * (falling ? 1 : 9) },
    ],
  }));
  if (!moving) return null;
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}
    >
      <Animated.View style={style}>
        {[0, 1].map((row) => (
          <View key={row} style={{ height }}>
            {Array.from({ length: stage.count }, (_, i) => (
              <View
                key={i}
                style={{
                  position: 'absolute',
                  top: (((i * 37) % 100) * height) / 100,
                  left: `${(i * 71) % 100}%`,
                  width: falling ? 1 : 2 + (i % 3),
                  height: falling ? (speed ? 42 : 9) + (i % 9) : 2 + (i % 3),
                  backgroundColor: stage.particleColor,
                  opacity: stage.particleOpacity,
                  borderRadius: 3,
                  transform: [{ rotate: rain ? '16deg' : speed ? '49deg' : '0deg' }],
                }}
              />
            ))}
          </View>
        ))}
      </Animated.View>
    </View>
  );
}
