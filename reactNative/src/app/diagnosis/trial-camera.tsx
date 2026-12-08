import { router, useIsFocused, useLocalSearchParams } from 'expo-router';

import { CameraDiagnosisFlow } from '@/features/diagnosis/CameraDiagnosisFlow';

export default function TrialCameraRoute() {
  const focused = useIsFocused();
  const { entry: requestedEntry } = useLocalSearchParams<{ entry?: string }>();
  const entry = requestedEntry === 'standard' ? 'standard' : 'trial';
  if (!focused) return null;

  return (
    <CameraDiagnosisFlow entry={entry}
      onBack={() => router.canGoBack() ? router.back() : router.replace(entry === 'trial' ? '/diagnosis/trial' : '/(tabs)/diagnosis')}
    />
  );
}
