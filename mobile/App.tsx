import { GestureHandlerRootView } from 'react-native-gesture-handler';
/**
 * The database gate is global; model profiles are required only by online surfaces.
 */
import React from 'react';
import { ActivityIndicator, AppState, Button, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider, useTheme } from './src/ui/theme';
import { AvatarProvider } from './src/ui/features/avatar';
import { typeStyle } from './src/ui/components/typography';
import { ScreenShell } from './src/ui/components/ScreenShell';
import { BrandLockup } from './src/ui/brand';
import { AppSessionProvider, useAppSession } from './src/ui/state/AppSessionContext';
import { AppNavigator } from './src/ui/navigation/AppNavigator';
import { recordStartupEvent } from '../src/application/observability/startupTrace';
import { installStartupTraceSink } from './src/startupTraceSink';
import { setAuthoredOutboxActive } from './src/runtime';

// First instrumented statement of the process: the K1/C-02 clock starts here.
installStartupTraceSink();
recordStartupEvent('app_boot_begin');

export default function App(): React.JSX.Element {
  return (
    <GestureHandlerRootView style={{flex: 1}}><ThemeProvider>
      <AvatarProvider>
        <SafeAreaProvider>
          <AppSessionProvider>
            <AppRoot />
          </AppSessionProvider>
        </SafeAreaProvider>
      </AvatarProvider>
    </ThemeProvider></GestureHandlerRootView>
  );
}

function AppRoot(): React.JSX.Element {
  const { loading, profile, databaseError, createFreshDatabase } = useAppSession();
  // Startup trace (convergence W0): boot "ends" when the first meaningful
  // screen is decided (navigator or a DB-baseline error).
  const bootEnded = React.useRef(false);
  React.useEffect(() => {
    if (!loading && !bootEnded.current) {
      bootEnded.current = true;
      recordStartupEvent('app_boot_end', { hasProfile: profile !== null });
    }
  }, [loading, profile]);
  React.useEffect(() => {
    if (loading || databaseError) return;
    setAuthoredOutboxActive(AppState.currentState === 'active');
    const subscription = AppState.addEventListener('change', state => setAuthoredOutboxActive(state === 'active'));
    return () => {
      subscription.remove();
      setAuthoredOutboxActive(false);
    };
  }, [loading, databaseError]);
  if (loading) return <BootstrapScreen />;
  if (databaseError) return <ScreenShell><View style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 20 }}>
    <Text accessibilityRole="header">需要新的开发数据基线</Text>
    <Text>{databaseError}</Text>
    <Button title="创建新的开发数据库" onPress={() => { void createFreshDatabase(); }} />
  </View></ScreenShell>;
  return <AppNavigator />;
}

/**
 * Branded bootstrap: mark, product name and the loading line. No fake progress
 * bar — the app is either still reading storage or already past this screen
 * (plan §6.3).
 */
function BootstrapScreen(): React.JSX.Element {
  const { theme } = useTheme();
  return (
    <ScreenShell>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: theme.space.xl }}>
        <BrandLockup />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space.sm }}>
          <ActivityIndicator color={theme.accent.primary} />
          <Text style={[typeStyle(theme, theme.type.small), { color: theme.text.secondary }]}>
            正在载入世界…
          </Text>
        </View>
      </View>
    </ScreenShell>
  );
}
