import { fetch } from 'expo/fetch';

import type { SelectedLeafImage } from '@/features/diagnosis/diagnosisDraft';
import { submitPrediction } from '@/features/diagnosis/submitPrediction';
import { sessionToken } from '@/lib/storage/sessionToken';

export function requestDiagnosis(image: SelectedLeafImage, isAuthenticated: boolean, profileId: string | null, signal: AbortSignal) {
  return submitPrediction({
    uri: image.uri,
    fileName: image.fileName,
    mimeType: image.mimeType,
    isAuthenticated,
    profileId: isAuthenticated ? profileId : null,
    readToken: sessionToken.readToken,
    request: fetch,
    apiOrigin: process.env.EXPO_PUBLIC_API_URL,
    allowHttp: __DEV__,
    signal,
  });
}
