import '../../global.css';

import { router, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useState } from 'react';

import { GluestackUIProvider } from '@/components/ui/gluestack-ui-provider';

import { StartupSessionProvider, useStartupSession } from '@/features/auth/StartupSession';
import { SessionFarewell } from '@/features/auth/screens/SessionFarewell';
import { DiagnosisDraftProvider } from '@/features/diagnosis/diagnosisDraft';
import { TabsSwipeLockProvider } from '@/features/notifications/TabsSwipeLockContext';
import { theme } from '@/theme/tokens';
import { RouteBackGesture } from '@/components/navigation/SwipeNavigation';
import { standaloneTabTarget } from '@/components/navigation/gesturePolicy';

function SessionStack() {
  const { session, isStartupWelcomePending } = useStartupSession();
  const signedIn = session.status === 'user';

  return (
    <Stack screenLayout={({ children, navigation, route }) => (
      <RouteBackGesture routeName={route.name} canGoBack={navigation.canGoBack()} onBack={() => navigation.goBack()}
        onTabSwipe={(direction) => {
          const target = standaloneTabTarget(route.name, direction);
          if (target) router.navigate(target);
        }}>
        {children}
      </RouteBackGesture>
    )} screenOptions={{
      headerShown: false,
      gestureEnabled: true,
      contentStyle: { backgroundColor: theme.colors.background },
    }}>
      <Stack.Protected guard={isStartupWelcomePending || !signedIn} redirectTo="/(tabs)/home">
        <Stack.Screen name="index" />
      </Stack.Protected>
      <Stack.Protected guard={session.status === 'guest'} redirectTo={signedIn ? '/(tabs)/home' : '/'}>
        <Stack.Screen name="login" options={{ gestureEnabled: false }} />
      </Stack.Protected>
      <Stack.Protected guard={session.status === 'guest' || signedIn} redirectTo="/">
        <Stack.Screen name="account" />
        <Stack.Screen name="account-deletion" options={{ gestureEnabled: false }} />
      </Stack.Protected>
      <Stack.Protected guard={signedIn} redirectTo="/">
        <Stack.Screen name="home" />
        <Stack.Screen name="account-settings" options={{ gestureEnabled: false }} />
      </Stack.Protected>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="diagnosis/preview" />
      <Stack.Screen name="diagnosis/analyzing" options={{ gestureEnabled: false }} />
      <Stack.Screen name="diagnosis/result" />
      <Stack.Screen name="prediction/[id]" />
      <Stack.Screen name="profiles/index" />
      <Stack.Screen name="profiles/editor" />
      <Stack.Screen name="profiles/[id]" />
      <Stack.Screen name="notifications" />
      <Stack.Screen name="gallery" />
    </Stack>
  );
}

function SessionExperience() {
  const { session } = useStartupSession();
  const owner = session.status === 'user' ? session.userId : null;
  const [scope, setScope] = useState({ owner, generation: 0 });
  if (scope.owner !== owner) {
    // Preserve the Guest result through login-to-save. Leaving/changing an
    // authenticated owner resets both private navigation and diagnosis memory
    // before the next owner can render the previous owner's data.
    setScope({ owner, generation: scope.generation + (scope.owner === null ? 0 : 1) });
  }
  return <DiagnosisDraftProvider key={scope.generation}><SessionStack /></DiagnosisDraftProvider>;
}

export default function RootLayout() {
  return (
    <GluestackUIProvider mode="light">
      <SafeAreaProvider>
        <StatusBar style="dark" />
        <TabsSwipeLockProvider>
          <StartupSessionProvider>
            <SessionExperience />
            <SessionFarewell />
          </StartupSessionProvider>
        </TabsSwipeLockProvider>
      </SafeAreaProvider>
    </GluestackUIProvider>
  );
}
