import {
  apiOrigin,
  authorized,
  changeAccountPassword,
  getAccountSecurity,
  issueAccountChallenge,
  loadAccount,
  signOutAccount,
  updateAccountName,
  uploadAccountAvatar,
  verifyAccountTwoFactor,
  type AccountDependencies,
} from '@/features/account/accountApi';
import {
  confirmDeletion,
  deletionCapability,
  deletionStatus,
  issueDeletion,
  resendDeletion,
  type DeletionReceipt,
} from '@/features/account/accountDeletionApi';

const ORIGIN = 'https://api.example.test';
const USER_ID = '11111111-1111-1111-1111-111111111111';
const REQ_ID = '22222222-2222-2222-2222-222222222222';
const CH_ID = '33333333-3333-3333-3333-333333333333';
const CH_ID_2 = '44444444-4444-4444-4444-444444444444';
const STATUS_TOKEN = 'a'.repeat(64);

function makeResponse(
  status: number,
  body?: unknown,
  headersMap: Record<string, string> = {},
  bytes?: Uint8Array,
): Response {
  return {
    status,
    headers: {
      get: (name: string) => headersMap[name] ?? headersMap[name.toLowerCase()] ?? null,
    },
    json: async () => body,
    arrayBuffer: async () => (bytes ? bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) : new ArrayBuffer(0)),
  } as unknown as Response;
}

function makeDeps(overrides: Partial<AccountDependencies> = {}): AccountDependencies {
  return {
    apiOrigin: ORIGIN,
    allowHttp: false,
    readToken: async () => 'jwt-token',
    clearToken: async () => {},
    request: async () => makeResponse(200, {}),
    ...overrides,
  };
}

describe('accountApi & accountDeletionApi', () => {
  describe('apiOrigin & authorized', () => {
    it('validates HTTPS/HTTP origin rules', () => {
      expect(apiOrigin('https://api.example.test', false)).toBe('https://api.example.test');
      expect(apiOrigin('http://127.0.0.1:5080', true)).toBe('http://127.0.0.1:5080');
      expect(apiOrigin('http://127.0.0.1:5080', false)).toBeNull();
      expect(apiOrigin('https://api.example.test/path', false)).toBeNull();
      expect(apiOrigin('not-a-url', true)).toBeNull();
    });

    it('handles pre-abort, storage failure, missing token, bad origin, network error, operation error, and timeout', async () => {
      const pre = new AbortController();
      pre.abort();
      expect(await authorized(makeDeps({ signal: pre.signal }), async () => 'ok')).toEqual({ kind: 'cancelled' });

      expect(
        await authorized(
          makeDeps({
            readToken: async () => {
              throw new Error('store');
            },
          }),
          async () => 'ok',
        ),
      ).toEqual({ kind: 'error', error: 'storage' });

      expect(await authorized(makeDeps({ readToken: async () => null }), async () => 'ok')).toEqual({ kind: 'expired' });
      expect(await authorized(makeDeps({ apiOrigin: 'bad' }), async () => 'ok')).toEqual({ kind: 'error', error: 'service' });

      expect(
        await authorized(
          makeDeps({
            request: async () => {
              throw new Error('offline');
            },
          }),
          async ({ request }) => request('/api/test'),
        ),
      ).toEqual({ kind: 'error', error: 'network' });

      expect(
        await authorized(makeDeps(), async () => {
          throw new Error('parse error');
        }),
      ).toEqual({ kind: 'error', error: 'service' });

      expect(
        await authorized(
          makeDeps({
            timeoutMs: 10,
            request: (_u, init) =>
              new Promise((_res, rej) => {
                init.signal?.addEventListener('abort', () => rej(new Error('timeout')));
              }),
          }),
          async ({ request }) => request('/api/slow'),
        ),
      ).toEqual({ kind: 'error', error: 'timeout' });
    });
  });

  describe('loadAccount & signOutAccount', () => {
    it('classifies 401, 500, Admin, inactive, malformed body, and avatar edge cases', async () => {
      expect(await loadAccount(USER_ID, makeDeps({ request: async () => makeResponse(401) }))).toEqual({ kind: 'expired' });
      expect(await loadAccount(USER_ID, makeDeps({ request: async () => makeResponse(503) }))).toEqual({ kind: 'error', error: 'service' });
      expect(
        await loadAccount(USER_ID, makeDeps({ request: async () => makeResponse(200, { id: USER_ID, role: 'Admin' }) })),
      ).toEqual({ kind: 'unsupported' });
      expect(
        await loadAccount(USER_ID, makeDeps({ request: async () => makeResponse(200, { id: USER_ID, role: 'Other' }) })),
      ).toEqual({ kind: 'error', error: 'service' });
      expect(
        await loadAccount(
          USER_ID,
          makeDeps({ request: async () => makeResponse(200, { id: USER_ID, role: 'User', isActive: false }) }),
        ),
      ).toEqual({ kind: 'expired' });
      expect(
        await loadAccount(
          USER_ID,
          makeDeps({ request: async () => makeResponse(200, { id: USER_ID, role: 'User', isActive: true, fullName: '', email: 'a@b.c' }) }),
        ),
      ).toEqual({ kind: 'error', error: 'service' });

      // Cross-origin avatar URL -> avatarUnavailable
      const badAvatar = await loadAccount(
        USER_ID,
        makeDeps({
          request: async () =>
            makeResponse(200, {
              id: USER_ID,
              role: 'User',
              isActive: true,
              fullName: 'An',
              email: 'an@example.com',
              avatarUrl: 'https://evil.example/api/users/avatar/1',
            }),
        }),
      );
      expect(badAvatar).toEqual({
        kind: 'loaded',
        profile: { id: USER_ID, fullName: 'An', email: 'an@example.com', avatarUri: null, avatarUnavailable: true },
      });

      // Avatar returns 401 -> expired
      expect(
        await loadAccount(
          USER_ID,
          makeDeps({
            request: async (url) =>
              url.includes('/avatar/')
                ? makeResponse(401)
                : makeResponse(200, {
                    id: USER_ID,
                    role: 'User',
                    isActive: true,
                    fullName: 'An',
                    email: 'an@example.com',
                    avatarUrl: '/api/users/avatar/img1',
                  }),
          }),
        ),
      ).toEqual({ kind: 'expired' });

      // Avatar unsupported MIME or empty bytes or network throw -> avatarUnavailable
      for (const avatarRes of [
        () => makeResponse(200, undefined, { 'Content-Type': 'image/gif', 'Content-Length': '4' }, new Uint8Array([1, 2, 3, 4])),
        () => makeResponse(200, undefined, { 'Content-Type': 'image/png', 'Content-Length': '0' }, new Uint8Array([])),
        () => Promise.reject(new Error('net')),
      ]) {
        const res = await loadAccount(
          USER_ID,
          makeDeps({
            request: async (url) =>
              url.includes('/avatar/')
                ? avatarRes()
                : makeResponse(200, {
                    id: USER_ID,
                    role: 'User',
                    isActive: true,
                    fullName: 'An',
                    email: 'an@example.com',
                    avatarUrl: '/api/users/avatar/img1',
                  }),
          }),
        );
        expect(res).toMatchObject({ kind: 'loaded', profile: { avatarUri: null, avatarUnavailable: true } });
      }

      // Valid PNG avatar -> base64 data URI (covers padding = and ==)
      const validAvatar = await loadAccount(
        USER_ID,
        makeDeps({
          request: async (url) =>
            url.includes('/avatar/')
              ? makeResponse(200, undefined, { 'Content-Type': 'image/png; charset=binary', 'Content-Length': '4' }, new Uint8Array([137, 80, 78, 71]))
              : makeResponse(200, {
                  id: USER_ID,
                  role: 'User',
                  isActive: true,
                  fullName: 'An',
                  email: 'an@example.com',
                  avatarUrl: '/api/users/avatar/img1',
                }),
        }),
      );
      expect(validAvatar).toMatchObject({
        kind: 'loaded',
        profile: { avatarUri: 'data:image/png;base64,iVBORw==', avatarUnavailable: false },
      });
    });

    it('handles signOutAccount serverConfirmed true, false, and clearToken storage error', async () => {
      expect(await signOutAccount(makeDeps({ request: async () => makeResponse(204) }))).toEqual({
        kind: 'signed-out',
        serverConfirmed: true,
      });
      expect(await signOutAccount(makeDeps({ request: async () => makeResponse(500) }))).toEqual({
        kind: 'signed-out',
        serverConfirmed: false,
      });
      expect(
        await signOutAccount(
          makeDeps({
            request: async () => makeResponse(204),
            clearToken: async () => {
              throw new Error('disk');
            },
          }),
        ),
      ).toEqual({ kind: 'error', error: 'storage' });
    });
  });

  describe('settings mutations (name, avatar, 2FA, password)', () => {
    it('covers updateAccountName validation, status mapping, and success', async () => {
      expect(await updateAccountName(USER_ID, '   ', makeDeps())).toMatchObject({ kind: 'invalid' });
      expect(await updateAccountName(USER_ID, 'a'.repeat(61), makeDeps())).toMatchObject({ kind: 'invalid' });
      expect(await updateAccountName(USER_ID, 'Minh', makeDeps({ request: async () => makeResponse(401) }))).toEqual({ kind: 'expired' });
      expect(await updateAccountName(USER_ID, 'Minh', makeDeps({ request: async () => makeResponse(400) }))).toEqual({ kind: 'error', error: 'rejected' });
      expect(await updateAccountName(USER_ID, 'Minh', makeDeps({ request: async () => makeResponse(409) }))).toEqual({ kind: 'error', error: 'conflict' });
      expect(await updateAccountName(USER_ID, 'Minh', makeDeps({ request: async () => makeResponse(429) }))).toEqual({ kind: 'error', error: 'rate-limited' });
      expect(await updateAccountName(USER_ID, 'Minh', makeDeps({ request: async () => makeResponse(500) }))).toEqual({ kind: 'error', error: 'service' });
      expect(
        await updateAccountName(
          USER_ID,
          'Minh',
          makeDeps({ request: async () => makeResponse(200, { id: USER_ID, role: 'User', isActive: true, fullName: 'Minh' }) }),
        ),
      ).toEqual({ kind: 'saved', fullName: 'Minh' });
    });

    it('covers uploadAccountAvatar validation, 413/415, invalid response, and success', async () => {
      const form = new FormData();
      expect(await uploadAccountAvatar(USER_ID, { size: 0, type: 'image/jpeg', body: form }, makeDeps())).toMatchObject({ kind: 'invalid' });
      expect(await uploadAccountAvatar(USER_ID, { size: 100, type: 'image/webp', body: form }, makeDeps())).toMatchObject({ kind: 'invalid' });
      expect(
        await uploadAccountAvatar(USER_ID, { size: 100, type: 'image/png', body: form }, makeDeps({ request: async () => makeResponse(415) })),
      ).toEqual({ kind: 'error', error: 'rejected' });
      expect(
        await uploadAccountAvatar(
          USER_ID,
          { size: 100, type: 'image/png', body: form },
          makeDeps({ request: async () => makeResponse(200, { id: USER_ID, role: 'User', isActive: true, fullName: 'M', avatarUrl: '/bad' }) }),
        ),
      ).toEqual({ kind: 'error', error: 'service' });
      expect(
        await uploadAccountAvatar(
          USER_ID,
          { size: 100, type: 'image/png', body: form },
          makeDeps({
            request: async () =>
              makeResponse(200, { id: USER_ID, role: 'User', isActive: true, fullName: 'M', avatarUrl: '/api/users/avatar/ok' }),
          }),
        ),
      ).toEqual({ kind: 'uploaded' });
    });

    it('covers getAccountSecurity, issueAccountChallenge, verifyAccountTwoFactor, and changeAccountPassword', async () => {
      expect(await getAccountSecurity(makeDeps({ request: async () => makeResponse(200, { enabled: true }) }))).toEqual({
        kind: 'security',
        enabled: true,
      });
      expect(await getAccountSecurity(makeDeps({ request: async () => makeResponse(200, { enabled: 'yes' }) }))).toEqual({
        kind: 'error',
        error: 'service',
      });

      const paths: string[] = [];
      const reqSpy = async (url: string) => {
        paths.push(url);
        return makeResponse(200, { challengeId: CH_ID_2 });
      };
      expect(await issueAccountChallenge({ purpose: 'password-change' }, makeDeps({ request: reqSpy }))).toEqual({
        kind: 'challenge',
        challengeId: CH_ID_2,
      });
      expect(
        await issueAccountChallenge({ purpose: 'two-factor', enabled: true, challengeId: CH_ID }, makeDeps({ request: reqSpy })),
      ).toEqual({ kind: 'challenge', challengeId: CH_ID_2 });
      expect(paths[0]).toBe(`${ORIGIN}/api/users/change-password/code`);
      expect(paths[1]).toBe(`${ORIGIN}/api/auth/two-factor/setup/resend?enabled=true`);

      // Same challengeId returned -> service error
      expect(
        await issueAccountChallenge(
          { purpose: 'password-change', challengeId: CH_ID },
          makeDeps({ request: async () => makeResponse(200, { challengeId: CH_ID }) }),
        ),
      ).toEqual({ kind: 'error', error: 'service' });

      expect(await verifyAccountTwoFactor({ enabled: true, challengeId: '', code: '12345678' }, makeDeps())).toMatchObject({ kind: 'invalid' });
      expect(
        await verifyAccountTwoFactor(
          { enabled: true, challengeId: CH_ID, code: '12345678' },
          makeDeps({ request: async () => makeResponse(204) }),
        ),
      ).toEqual({ kind: 'verified' });

      expect(
        await changeAccountPassword(
          {
            currentPassword: 'oldPassword',
            newPassword: 'oldPassword',
            confirmPassword: 'oldPassword',
            verificationChallengeId: CH_ID,
            verificationCode: '12345678',
          },
          makeDeps(),
        ),
      ).toMatchObject({ kind: 'invalid' });

      // Exceeds 72 UTF-8 bytes
      expect(
        await changeAccountPassword(
          {
            currentPassword: 'oldPassword',
            newPassword: 'á'.repeat(37),
            confirmPassword: 'á'.repeat(37),
            verificationChallengeId: CH_ID,
            verificationCode: '12345678',
          },
          makeDeps(),
        ),
      ).toMatchObject({ kind: 'invalid' });

      // Invalid lone surrogate fails encodeURIComponent
      expect(
        await changeAccountPassword(
          {
            currentPassword: 'oldPassword',
            newPassword: 'abcdef\uD800',
            confirmPassword: 'abcdef\uD800',
            verificationChallengeId: CH_ID,
            verificationCode: '12345678',
          },
          makeDeps(),
        ),
      ).toMatchObject({ kind: 'invalid' });

      expect(
        await changeAccountPassword(
          {
            currentPassword: 'oldPassword',
            newPassword: 'newPassword1',
            confirmPassword: 'newPassword1',
            verificationChallengeId: CH_ID,
            verificationCode: '12345678',
          },
          makeDeps({ request: async () => makeResponse(204) }),
        ),
      ).toEqual({ kind: 'password-changed' });
    });
  });

  describe('accountDeletionApi', () => {
    const receipt: DeletionReceipt = {
      requestId: REQ_ID,
      challengeId: CH_ID,
      statusToken: STATUS_TOKEN,
      userId: USER_ID,
      origin: ORIGIN,
    };

    it('covers deletionCapability, issueDeletion, resendDeletion, deletionStatus, and confirmDeletion', async () => {
      expect(await deletionCapability(makeDeps({ request: async () => makeResponse(404) }))).toEqual({ kind: 'unavailable' });
      expect(await deletionCapability(makeDeps({ request: async () => makeResponse(500) }))).toEqual({ kind: 'error' });
      expect(
        await deletionCapability(
          makeDeps({ request: async () => makeResponse(200, { available: true, retentionPolicy: 'anonymized-history', reauthentication: 'email-otp' }) }),
        ),
      ).toEqual({ kind: 'available' });
      expect(
        await deletionCapability(makeDeps({ request: async () => makeResponse(200, { available: false }) })),
      ).toEqual({ kind: 'unavailable' });

      expect(
        await issueDeletion(
          USER_ID,
          makeDeps({
            request: async () =>
              makeResponse(200, {
                requestId: REQ_ID,
                challengeId: CH_ID,
                statusToken: STATUS_TOKEN,
                retentionPolicy: 'anonymized-history',
              }),
          }),
        ),
      ).toEqual({ kind: 'issued', receipt });
      expect(await issueDeletion(USER_ID, makeDeps({ request: async () => makeResponse(500) }))).toEqual({ kind: 'error' });

      expect(await resendDeletion({ ...receipt, requestId: 'bad' }, makeDeps())).toEqual({ kind: 'invalid' });
      expect(await resendDeletion(receipt, makeDeps({ request: async () => makeResponse(200, { challengeId: CH_ID_2 }) }))).toEqual({
        kind: 'resent',
        challengeId: CH_ID_2,
      });
      expect(await resendDeletion(receipt, makeDeps({ request: async () => makeResponse(200, { challengeId: CH_ID }) }))).toEqual({
        kind: 'error',
      });

      expect(await deletionStatus({ ...receipt, statusToken: 'short' }, makeDeps())).toEqual({ kind: 'error' });
      expect(await deletionStatus(receipt, makeDeps({ request: async () => makeResponse(404) }))).toEqual({ kind: 'expired' });
      expect(await deletionStatus(receipt, makeDeps({ request: async () => makeResponse(500) }))).toEqual({ kind: 'error' });
      expect(
        await deletionStatus(
          receipt,
          makeDeps({ request: async () => makeResponse(200, { retentionPolicy: 'anonymized-history', state: 'completed' }) }),
        ),
      ).toEqual({ kind: 'completed' });

      const saveReceipt = jest.fn(async () => {});
      expect(await confirmDeletion(receipt, '123', true, saveReceipt, makeDeps())).toEqual({ kind: 'invalid' });
      expect(
        await confirmDeletion(
          receipt,
          '12345678',
          true,
          async () => {
            throw new Error('storage');
          },
          makeDeps(),
        ),
      ).toEqual({ kind: 'storage-error' });
      expect(
        await confirmDeletion(receipt, '12345678', true, saveReceipt, makeDeps({ request: async () => makeResponse(204) })),
      ).toEqual({ kind: 'completed' });
      expect(
        await confirmDeletion(receipt, '12345678', true, saveReceipt, makeDeps({ request: async () => makeResponse(409) })),
      ).toEqual({ kind: 'invalid' });
      // Network error during POST falls back to deletionStatus
      let call = 0;
      expect(
        await confirmDeletion(
          receipt,
          '12345678',
          true,
          saveReceipt,
          makeDeps({
            request: async () => {
              call += 1;
              if (call === 1) throw new Error('dropped');
              return makeResponse(200, { retentionPolicy: 'anonymized-history', state: 'pending' });
            },
          }),
        ),
      ).toEqual({ kind: 'pending' });
    });
  });
});
