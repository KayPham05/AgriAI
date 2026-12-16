import { Redirect, router } from 'expo-router';
import { useCallback } from 'react';

import { useStartupSession } from '@/features/auth/StartupSession';
import { useDiagnosisDraft } from '@/features/diagnosis/diagnosisDraft';
import { AnalyzingScreen } from '@/features/diagnosis/screens/AnalyzingScreen';
import { requestDiagnosis } from '@/features/diagnosis/requestDiagnosis';

export default function AnalyzingRoute() {
  const { session } = useStartupSession();
  const isUser = session.status === 'user';
  const { draft, analysisApproved, profileId, setLastResult } = useDiagnosisDraft();

  const handleSubmit = useCallback(
    (signal: AbortSignal) => {
      if (!draft || !analysisApproved) return Promise.resolve({ kind: 'error', reason: 'service' } as const);
      return requestDiagnosis(draft, isUser, profileId, signal);
    },
    [analysisApproved, draft, isUser, profileId],
  );

  if (!analysisApproved) return <Redirect href="/diagnosis/preview" />;

  return (
    <AnalyzingScreen
      image={draft}
      isAuthenticated={isUser}
      onSubmit={handleSubmit}
      onCompleted={(result) => {
        setLastResult(result);
        router.replace('/diagnosis/result');
      }}
      onCancel={() => router.back()}
      onOpenHistory={() => router.replace('/(tabs)/history')}
    />
  );
}
