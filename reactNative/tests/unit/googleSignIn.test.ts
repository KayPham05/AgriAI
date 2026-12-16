import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { chooseGoogleAccount } from '@/features/auth/googleSignIn';

jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: { hasPlayServices: jest.fn(), configure: jest.fn(), signIn: jest.fn() },
}));

const signIn = jest.mocked(GoogleSignin.signIn);

it('returns the ID token from the native account chooser', async () => {
  signIn.mockResolvedValueOnce({
    type: 'success',
    data: {
      idToken: 'google-id', serverAuthCode: null, scopes: [],
      user: { id: '1', name: null, email: 'a@example.test', photo: null, givenName: null, familyName: null },
    },
  });
  await expect(chooseGoogleAccount(new AbortController().signal)).resolves.toBe('google-id');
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
