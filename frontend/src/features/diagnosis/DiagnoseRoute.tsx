'use client';
import { DiagnosePage } from '@/views/DiagnosePage';
import { useAgriculturalProfiles, useAuth, useHistory } from '@/providers/AppContexts';
import { useActivePlants } from '@/hooks/useActivePlants';
import { isDiagnosablePlant } from '@/features/diagnosis/diagnosisScope';
export function DiagnoseRoute() {
  const { session, profile, openAuthentication } = useAuth();
  const { addPrediction } = useHistory();
  const { plants } = useActivePlants();
  const { profiles, createProfile, recordPrediction } = useAgriculturalProfiles();
  return (
    <DiagnosePage
      authToken={session?.token}
      onRequestLogin={() => openAuthentication('login')}
      onPredictionCreated={addPrediction}
      supportedPlants={plants.filter(isDiagnosablePlant)}
      agriculturalProfiles={profiles}
      onCreateAgriculturalProfile={createProfile}
      profileOwnerName={profile.name}
      onProfileSaved={recordPrediction}
    />
  );
}
