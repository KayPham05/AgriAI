import { router, useIsFocused } from 'expo-router';

import { CameraDiagnosisFlow } from '@/features/diagnosis/CameraDiagnosisFlow';

export function DiagnosisEntry({ trial = false }: { trial?: boolean }) {
  const focused = useIsFocused();
  if (!focused) return null;

  return (
    <CameraDiagnosisFlow
      entry={trial ? 'trial' : 'standard'}
      embedded={!trial}
      onBack={() => (router.canGoBack() ? router.back() : router.replace(trial ? '/' : '/(tabs)/home'))}
    />
  );
}
