import '../../global.css';

import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useState } from 'react';

import { GluestackUIProvider } from '@/components/ui/gluestack-ui-provider';

import { StartupSessionProvider, useStartupSession } from '@/features/auth/StartupSession';
import { PredictionDeletionProvider } from '@/features/history/PredictionDeletion';
import { InitialPasswordGate } from '@/features/auth/screens/InitialPasswordGate';
import { SessionFarewell } from '@/features/auth/screens/SessionFarewell';
import { DiagnosisDraftProvider } from '@/features/diagnosis/diagnosisDraft';
import { TabsSwipeLockProvider } from '@/features/notifications/TabsSwipeLockContext';
import { RealtimeEventsProvider } from '@/features/realtime/RealtimeEventsProvider';
import { theme } from '@/theme/tokens';
import { InteractiveStack } from '@/components/navigation/InteractiveStack';
import { SwipeNavigationView } from '@/components/navigation/SwipeNavigation';
import { standaloneTabTarget } from '@/components/navigation/gesturePolicy';

function SessionStack() {
  const { session, isStartupWelcomePending } = useStartupSession();
  const signedIn = session.status === 'user';

  return (
    <InteractiveStack
      screenLayout={({ children, route }) => (
        route.name === 'home' || route.name === 'account'
          ? (
            <SwipeNavigationView
              mode="tab"
              onSwipe={(direction) => {
                const target = standaloneTabTarget(route.name, direction);
                if (target) router.navigate(target);
              }}
            >
              {children}
            </SwipeNavigationView>
          )
          : children
      )}
      screenOptions={{
        headerShown: false,
        gestureEnabled: true,
        contentStyle: { backgroundColor: theme.colors.background },
      }}
    >
      <InteractiveStack.Protected guard={isStartupWelcomePending || !signedIn} redirectTo="/(tabs)/home">
        <InteractiveStack.Screen name="index" />
      </InteractiveStack.Protected>
      <InteractiveStack.Protected guard={session.status === 'guest'} redirectTo={signedIn ? '/(tabs)/home' : '/'}>
        <InteractiveStack.Screen name="login" options={{ gestureEnabled: false }} />
      </InteractiveStack.Protected>
      <InteractiveStack.Protected guard={session.status === 'guest' || signedIn} redirectTo="/">
        <InteractiveStack.Screen name="account" />
        <InteractiveStack.Screen name="account-deletion" options={{ gestureEnabled: false }} />
      </InteractiveStack.Protected>
      <InteractiveStack.Protected guard={signedIn} redirectTo="/">
        <InteractiveStack.Screen name="home" />
        <InteractiveStack.Screen name="account-settings" options={{ gestureEnabled: false }} />
      </InteractiveStack.Protected>
      <InteractiveStack.Screen name="(tabs)" />
      <InteractiveStack.Screen name="diagnosis/preview" />
      <InteractiveStack.Screen name="diagnosis/analyzing" options={{ gestureEnabled: false }} />
      <InteractiveStack.Screen name="diagnosis/result" />
      <InteractiveStack.Screen name="prediction/[id]" />
      <InteractiveStack.Screen name="profiles/index" />
      <InteractiveStack.Screen name="profiles/editor" />
      <InteractiveStack.Screen name="profiles/[id]" />
      <InteractiveStack.Screen name="notifications" />
      <InteractiveStack.Screen name="gallery" />
    </InteractiveStack>
  );
}

function SessionExperience() {
  const { session, isEndingSession, registerBeforeSessionEnd } = useStartupSession();
  const owner = session.status === 'user' ? session.userId : null;
  const [scope, setScope] = useState({ owner, generation: 0 });
  if (scope.owner !== owner) {
    // Preserve the Guest result through login-to-save. Leaving/changing an
    // authenticated owner resets both private navigation and diagnosis memory
    // before the next owner can render the previous owner's data.
    setScope({ owner, generation: scope.generation + (scope.owner === null ? 0 : 1) });
  }
  return (
    <DiagnosisDraftProvider key={scope.generation}>
      <PredictionDeletionProvider
        key={owner}
        isEndingSession={isEndingSession}
        registerBeforeSessionEnd={registerBeforeSessionEnd}
      >
        <SessionStack />
      </PredictionDeletionProvider>
    </DiagnosisDraftProvider>
  );
}

export default function RootLayout() {
  return (
    <GluestackUIProvider mode="light">
      <SafeAreaProvider>
        <StatusBar style="dark" />
        <TabsSwipeLockProvider>
          <StartupSessionProvider>
            <RealtimeEventsProvider>
              <SessionExperience />
              <InitialPasswordGate />
              <SessionFarewell />
            </RealtimeEventsProvider>
          </StartupSessionProvider>
        </TabsSwipeLockProvider>
      </SafeAreaProvider>
    </GluestackUIProvider>
  );
}
