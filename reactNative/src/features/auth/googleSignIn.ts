import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform } from 'react-native';

const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim();
const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim();

type GoogleSignInConfig = {
  platform: string;
  expoGo: boolean;
  webId?: string;
  iosId?: string;
};

export function isGoogleSignInAvailable({ platform, expoGo, webId, iosId }: GoogleSignInConfig) {
  if (expoGo || !webId) return false;
  return platform === 'android' || (platform === 'ios' && Boolean(iosId));
}

export const googleSignInAvailable = isGoogleSignInAvailable({
  platform: Platform.OS,
  expoGo: Constants.executionEnvironment === ExecutionEnvironment.StoreClient,
  webId: webClientId,
  iosId: iosClientId,
});

export async function chooseGoogleAccount(signal: AbortSignal): Promise<string | null> {
  if (signal.aborted) return null;
  // Loading the SDK at route import time would crash Expo Go, which lacks RNGoogleSignin.
  const { GoogleSignin }: typeof import('@react-native-google-signin/google-signin') =
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- defer native module lookup until sign-in
    require('@react-native-google-signin/google-signin');
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  if (signal.aborted) return null;
  GoogleSignin.configure({ webClientId, iosClientId });
  // A previous login may have been rejected by the API after Google cached the account.
  await GoogleSignin.signOut().catch(() => undefined);
  if (signal.aborted) return null;
  const result = await GoogleSignin.signIn();
  if (signal.aborted || result.type === 'cancelled') return null;
  if (!result.data.idToken) throw new Error('Missing Google ID token');
  return result.data.idToken;
}
