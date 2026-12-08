import { useRouter } from 'expo-router';

import { useStartupSession } from '@/features/auth/StartupSession';
import { StartupFrame, StartupStatus } from '@/features/auth/screens/StartupStatus';
import { WelcomeScreen } from '@/features/onboarding/screens/WelcomeScreen';

export function StartupScreen() {
  const { session, isStartupWelcomePending, canRetry, retry } = useStartupSession();
  const router = useRouter();
  const visibleSession = isStartupWelcomePending ? { status: 'loading' } as const : session;

  if (visibleSession.status === 'guest') {
    return <WelcomeScreen availableIntents={['login', 'guest-diagnosis', 'catalog', 'settings']} onNavigate={(intent) => {
      if (intent === 'guest-diagnosis') router.push('/diagnosis/trial');
      else if (intent === 'catalog') router.push({ pathname: '/login', params: { returnTo: '/(tabs)/catalog' } });
      else if (intent === 'login') router.push('/login');
      else if (intent === 'settings') router.push('/device-settings');
    }} />;
  }
  if (visibleSession.status === 'user') return null;
  const kind = visibleSession.status === 'retry' ? visibleSession.reason : visibleSession.status;

  return (
    <StartupFrame>
      <StartupStatus kind={kind} onRetry={canRetry && !isStartupWelcomePending ? retry : undefined} />
    </StartupFrame>
  );
}
