import { fetch } from 'expo/fetch';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { useStartupSession } from '@/features/auth/StartupSession';
import { resolveLocalCondition } from '@/features/catalog/localCatalog';
import { useDiagnosisDraft } from '@/features/diagnosis/diagnosisDraft';
import { saveGuestPrediction } from '@/features/diagnosis/saveGuestPrediction';
import { DiagnosisResultScreen, type DiagnosisResultScreenProps } from '@/features/diagnosis/screens/DiagnosisResultScreen';
import { resolvePlantDiseaseInfo } from '@/features/diagnosis/submitPrediction';
import { assignPredictionProfile } from '@/features/history/predictionDetailApi';
import { fetchAgriculturalProfiles, type AgriculturalProfileItem } from '@/features/profiles/fetchAgriculturalProfiles';
import { sessionToken } from '@/lib/storage/sessionToken';

export function DiagnosisResultFeature({
  onReturnToScanner, trialPresentation,
}: Pick<DiagnosisResultScreenProps, 'trialPresentation'> & { onReturnToScanner?: () => void } = {}) {
  const { session } = useStartupSession();
  const isUser = session.status === 'user';
  const { draft, entry, lastResult, setLastResult, clearDraft } = useDiagnosisDraft();
  const [profiles, setProfiles] = useState<AgriculturalProfileItem[]>([]);
  const { plantName, diseaseName } = resolvePlantDiseaseInfo(lastResult?.predictedPlantDisease);
  const catalogConditionId = resolveLocalCondition(plantName, diseaseName, lastResult?.predictedPlantDisease?.className);

  const deps = useCallback(
    (signal?: AbortSignal) => ({
      readToken: sessionToken.readToken,
      request: fetch,
      apiOrigin: process.env.EXPO_PUBLIC_API_URL,
      allowHttp: __DEV__,
      signal,
    }),
    [],
  );

  useEffect(() => {
    if (!isUser) return;
    const controller = new AbortController();
    void fetchAgriculturalProfiles(deps(controller.signal)).then((res) => {
      if (!controller.signal.aborted && res.kind === 'loaded') setProfiles(res.profiles);
    });
    return () => controller.abort();
  }, [isUser, deps]);

  return (
    <DiagnosisResultScreen
      result={lastResult}
      embedded={Boolean(onReturnToScanner) && !trialPresentation}
      trialPresentation={trialPresentation}
      localImageUri={draft?.uri}
      isAuthenticated={isUser}
      profiles={profiles}
      onAssignProfile={
        isUser && lastResult
          ? async (profileId) => {
              const res = await assignPredictionProfile(lastResult.id, profileId, deps());
              if (res.kind === 'ok') {
                setLastResult({ ...lastResult, agriculturalProfileId: profileId });
              }
              return res;
            }
          : undefined
      }
      onNewDiagnosis={onReturnToScanner ?? (() => {
        clearDraft();
        if (entry === 'trial') router.dismissTo('/diagnosis/trial');
        else router.replace('/(tabs)/diagnosis');
      })}
      onLoginToSave={() => router.push({ pathname: '/login', params: { returnTo: '/diagnosis/result' } })}
      onSaveGuest={(guestToken) =>
        saveGuestPrediction({
          guestToken,
          readToken: sessionToken.readToken,
          request: fetch,
          apiOrigin: process.env.EXPO_PUBLIC_API_URL,
          allowHttp: __DEV__,
        })
      }
      onOpenHistory={() => router.replace('/(tabs)/history')}
      onOpenCatalogCondition={catalogConditionId ? () => router.push({ pathname: '/catalog/diseases/[id]', params: { id: catalogConditionId } }) : undefined}
      onBack={onReturnToScanner ?? (() => router.back())}
    />
  );
}
