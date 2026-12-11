import { deleteItemAsync, getItemAsync, setItemAsync, WHEN_UNLOCKED_THIS_DEVICE_ONLY } from 'expo-secure-store';

export const sessionTokenKey = 'agrivision.session.access-token';
let temporaryToken: string | null = null;

export const sessionToken = {
  readToken: async () => temporaryToken ?? getItemAsync(sessionTokenKey),
  clearToken: async () => {
    await deleteItemAsync(sessionTokenKey);
    temporaryToken = null;
  },
  saveToken: async (token: string) => {
    await setItemAsync(sessionTokenKey, token, { keychainAccessible: WHEN_UNLOCKED_THIS_DEVICE_ONLY });
    temporaryToken = null;
  },
  saveTemporaryToken: async (token: string) => {
    await deleteItemAsync(sessionTokenKey);
    temporaryToken = token;
  },
};
