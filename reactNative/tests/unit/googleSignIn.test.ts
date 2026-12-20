import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { chooseGoogleAccount, isGoogleSignInAvailable } from '@/features/auth/googleSignIn';

jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: { hasPlayServices: jest.fn(), configure: jest.fn(), signOut: jest.fn().mockResolvedValue(null), signIn: jest.fn() },
}));

const signIn = jest.mocked(GoogleSignin.signIn);
const account = {
  idToken: 'google-id', serverAuthCode: null, scopes: [],
  user: { id: '1', name: null, email: 'a@example.test', photo: null, givenName: null, familyName: null },
};

it('returns the ID token from the native account chooser', async () => {
  signIn.mockResolvedValueOnce({ type: 'success', data: account });
  await expect(chooseGoogleAccount(new AbortController().signal)).resolves.toBe('google-id');
});

it('rejects a successful Google response without an ID token', async () => {
  signIn.mockResolvedValueOnce({ type: 'success', data: { ...account, idToken: null } });
  await expect(chooseGoogleAccount(new AbortController().signal)).rejects.toThrow('Missing Google ID token');
});

it.each([
  { platform: 'android', expoGo: true, webId: 'web', iosId: '', expected: false },
  { platform: 'ios', expoGo: true, webId: 'web', iosId: 'ios', expected: false },
  { platform: 'ios', expoGo: false, webId: 'web', iosId: undefined, expected: false },
  { platform: 'ios', expoGo: false, webId: 'web', iosId: 'ios', expected: true },
  { platform: 'android', expoGo: false, webId: undefined, iosId: '', expected: false },
  { platform: 'android', expoGo: false, webId: 'web', iosId: '', expected: true },
])('checks Google sign-in availability for %j', ({ expected, ...config }) => {
  expect(isGoogleSignInAvailable(config)).toBe(expected);
});

it('treats dismissal as cancellation', async () => {
  signIn.mockResolvedValueOnce({ type: 'cancelled', data: null });
  await expect(chooseGoogleAccount(new AbortController().signal)).resolves.toBeNull();
});

it('does not launch the picker after leaving the screen', async () => {
  const controller = new AbortController();
  controller.abort();
  await expect(chooseGoogleAccount(controller.signal)).resolves.toBeNull();
  expect(signIn).not.toHaveBeenCalled();
});

it('clears the previous Google session before opening the picker', async () => {
  signIn.mockResolvedValueOnce({ type: 'success', data: account });
  await chooseGoogleAccount(new AbortController().signal);
  const [cleanup] = jest.mocked(GoogleSignin.signOut).mock.invocationCallOrder;
  expect(cleanup).toBeGreaterThan(jest.mocked(GoogleSignin.configure).mock.invocationCallOrder[0]);
  expect(cleanup).toBeLessThan(signIn.mock.invocationCallOrder[0]);
});

it('still allows sign-in if Google session cleanup fails', async () => {
  jest.mocked(GoogleSignin.signOut).mockRejectedValueOnce(new Error('No session'));
  signIn.mockResolvedValueOnce({ type: 'success', data: account });
  await expect(chooseGoogleAccount(new AbortController().signal)).resolves.toBe('google-id');
});

it('skips the picker when the user leaves during Google session cleanup', async () => {
  const controller = new AbortController();
  jest.mocked(GoogleSignin.signOut).mockImplementationOnce(async () => {
    controller.abort();
    return null;
  });
  signIn.mockResolvedValueOnce({ type: 'success', data: account });
  await expect(chooseGoogleAccount(controller.signal)).resolves.toBeNull();
  expect(signIn).not.toHaveBeenCalled();
});
