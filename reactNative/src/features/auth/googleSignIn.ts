import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform } from 'react-native';

const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim();
const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim();

export const googleSignInAvailable = Boolean(webClientId)
  && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient
  && (Platform.OS === 'android' || (Platform.OS === 'ios' && Boolean(iosClientId)));

export async function chooseGoogleAccount(signal: AbortSignal): Promise<string | null> {
  if (signal.aborted) return null;
  // Loading the SDK at route import time would crash Expo Go, which lacks RNGoogleSignin.
  const { GoogleSignin }: typeof import('@react-native-google-signin/google-signin') =
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- defer native module lookup until sign-in
    require('@react-native-google-signin/google-signin');
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  if (signal.aborted) return null;
  GoogleSignin.configure({ webClientId, iosClientId });
  const result = await GoogleSignin.signIn();
  if (signal.aborted || result.type === 'cancelled') return null;
  if (!result.data.idToken) throw new Error('Missing Google ID token');
  return result.data.idToken;
}
