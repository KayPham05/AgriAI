import { router } from 'expo-router';

import { useDiagnosisDraft } from '@/features/diagnosis/diagnosisDraft';
import { defaultImageSourceAdapter } from '@/features/diagnosis/imageSource';
import { DiagnosisScreen } from '@/features/diagnosis/screens/DiagnosisScreen';

export function DiagnosisEntry({ trial = false }: { trial?: boolean }) {
  const { setDraft } = useDiagnosisDraft();
  return (
    <DiagnosisScreen
      adapter={defaultImageSourceAdapter}
      onCapture={() => router.push({ pathname: '/diagnosis/trial-camera', params: { entry: trial ? 'trial' : 'standard' } })}
      trial={trial ? { onBack: () => router.canGoBack() ? router.back() : router.replace('/') } : undefined}
      onImageSelected={(image) => {
        setDraft(image, trial ? 'trial' : 'standard');
        router.push('/diagnosis/preview');
      }}
    />
  );
}
