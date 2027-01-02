import { restoreSession } from '@/features/auth/restoreSession';
import {
  requestPasswordReset,
  resendLoginOtp,
  resetPassword,
  submitGoogleLogin,
  submitLogin,
  submitRegistration,
  verifyLoginOtp,
  verifyPasswordResetCode,
} from '@/features/auth/submitLogin';

const ORIGIN = 'https://api.example.test';

function jsonRes(status: number, body?: unknown) {
  return { status, json: async () => body };
}

describe('Google sign-in and account linking', () => {
  const request = jest.fn();
  const saveToken = jest.fn();
  const deps = { apiOrigin: ORIGIN, request, saveToken };

  it.each([200, 429])('discards HTTP %i when sign-in is cancelled while reading JSON', async status => {
    const controller = new AbortController();
    request.mockResolvedValueOnce({
      status,
      json: async () => {
        controller.abort();
        return { token: 'stale', user: { role: 'User', id: 'u1', fullName: 'An' } };
      },
    });
    expect(await submitGoogleLogin('google-token', { ...deps, signal: controller.signal }))
      .toEqual({ kind: 'cancelled' });
    expect(saveToken).not.toHaveBeenCalled();
  });

  it('rejects a missing server origin before sending a credential', async () => {
    expect(await submitGoogleLogin('google-token', { request, saveToken }))
      .toEqual({ kind: 'error', error: 'service' });
    expect(request).not.toHaveBeenCalled();
  });

  it.each(['   ', 'a'.repeat(8193)])('rejects invalid credentials locally (case %#)', async credential => {
    expect(await submitGoogleLogin(credential, deps)).toEqual({ kind: 'error', error: 'google' });
    expect(request).not.toHaveBeenCalled();
    expect(saveToken).not.toHaveBeenCalled();
  });

  it.each([
    [400, undefined, 'google-rejected'],
    [401, undefined, 'google'],
    [409, { code: 'GOOGLE_LINK_PASSWORD_REQUIRED' }, 'google-link-password-required'],
    [409, { code: 'UNKNOWN' }, 'service'],
    [409, null, 'service'],
    [429, undefined, 'rate-limited'],
    [200, null, 'service'],
  ] as const)('handles HTTP %i without saving a session (case %#)', async (status, body, error) => {
    request.mockResolvedValueOnce(jsonRes(status, body));
    expect(await submitGoogleLogin('google-token', deps)).toEqual({ kind: 'error', error });
    expect(saveToken).not.toHaveBeenCalled();
  });

  it('sends the linking password but waits for the OTP before persisting a session', async () => {
    request.mockResolvedValueOnce(jsonRes(202, { challengeId: 'challenge' }));
    expect(await submitGoogleLogin('google-token', deps, 'current-password')).toEqual({
      kind: 'otp-required', challengeId: 'challenge',
    });
    expect(request).toHaveBeenCalledWith(ORIGIN + '/api/auth/google', expect.objectContaining({
      method: 'POST', body: JSON.stringify({ credential: 'google-token', currentPassword: 'current-password' }),
    }));
    expect(saveToken).not.toHaveBeenCalled();
  });

  it('preserves the initial password requirement after Google sign-in', async () => {
    request.mockResolvedValueOnce(jsonRes(200, {
      token: 'session', user: { role: 'User', id: 'u1', fullName: 'An', requiresPasswordSetup: true },
    }));
    expect(await submitGoogleLogin('google-token', deps)).toEqual({
      kind: 'authenticated', userId: 'u1', fullName: 'An', requiresPasswordSetup: true,
    });
    expect(saveToken).toHaveBeenCalledWith('session');
  });
});

describe('authApi — submitLogin, registration, OTP, and password recovery', () => {
  describe('submitLogin & submitRegistration validation and responses', () => {
    it('validates login fields locally (empty, malformed email, >72-byte UTF-8 password)', async () => {
      const request = jest.fn();
      const saveToken = jest.fn();

      expect(await submitLogin({ email: ' ', password: ' ' }, { apiOrigin: ORIGIN, request, saveToken })).toEqual({
        kind: 'invalid',
        fields: { email: 'required', password: 'required' },
      });

      expect(
        await submitLogin({ email: 'not-an-email', password: 'á'.repeat(37) }, { apiOrigin: ORIGIN, request, saveToken }),
      ).toEqual({
        kind: 'invalid',
        fields: { email: 'format', password: 'too-long' },
      });

      // Multi-byte emoji (4 bytes each -> 19 * 4 = 76 > 72)
      expect(
        await submitLogin({ email: 'a@b.co', password: '🍅'.repeat(19) }, { apiOrigin: ORIGIN, request, saveToken }),
      ).toEqual({
        kind: 'invalid',
        fields: { password: 'too-long' },
      });

      expect(request).not.toHaveBeenCalled();
    });

    it('validates registration fullName and short password locally', async () => {
      const request = jest.fn();
      const saveToken = jest.fn();

      expect(
        await submitRegistration(
          { fullName: '  ', email: 'user@example.com', password: '123' },
          { apiOrigin: ORIGIN, request, saveToken },
        ),
      ).toEqual({
        kind: 'invalid',
        fields: { fullName: 'required', password: 'too-short' },
      });

      expect(
        await submitRegistration(
          { fullName: 'a'.repeat(101), email: 'user@example.com', password: 'validPassword' },
          { apiOrigin: ORIGIN, request, saveToken },
        ),
      ).toEqual({
        kind: 'invalid',
        fields: { fullName: 'too-long' },
      });
    });

    it('handles login 401, 202 OTP challenge, 200 user, Admin rejection, malformed payload, and storage error', async () => {
      const saveToken = jest.fn(async () => {});

      expect(
        await submitLogin(
          { email: 'USER@Example.com ', password: 'secret' },
          { apiOrigin: ORIGIN, request: async () => jsonRes(401), saveToken },
        ),
      ).toEqual({ kind: 'error', error: 'credentials' });

      expect(
        await submitLogin(
          { email: 'user@example.com', password: 'secret' },
          { apiOrigin: ORIGIN, request: async () => jsonRes(202, { challengeId: 'ch-123' }), saveToken },
        ),
      ).toEqual({ kind: 'otp-required', challengeId: 'ch-123' });

      expect(
        await submitLogin(
          { email: 'user@example.com', password: 'secret' },
          {
            apiOrigin: ORIGIN,
            request: async () => jsonRes(200, { token: 'jwt-1', user: { id: 'u1', role: 'Admin', fullName: 'Adm' } }),
            saveToken,
          },
        ),
      ).toEqual({ kind: 'error', error: 'unsupported-account' });

      expect(
        await submitLogin(
          { email: 'user@example.com', password: 'secret' },
          { apiOrigin: ORIGIN, request: async () => jsonRes(200, { token: 'jwt-1', user: null }), saveToken },
        ),
      ).toEqual({ kind: 'error', error: 'service' });

      expect(
        await submitLogin(
          { email: 'user@example.com', password: 'secret' },
          { apiOrigin: ORIGIN, request: async () => jsonRes(200, null), saveToken },
        ),
      ).toEqual({ kind: 'error', error: 'service' });

      expect(
        await submitLogin(
          { email: 'user@example.com', password: 'secret' },
          {
            apiOrigin: ORIGIN,
            request: async () => jsonRes(200, { token: '', user: { id: 'u1', role: 'User', fullName: 'N' } }),
            saveToken,
          },
        ),
      ).toEqual({ kind: 'error', error: 'service' });

      const failingSave = jest.fn(async () => {
        throw new Error('keychain locked');
      });
      expect(
        await submitLogin(
          { email: 'user@example.com', password: 'secret' },
          {
            apiOrigin: ORIGIN,
            request: async () => jsonRes(200, { token: 'jwt-1', user: { id: 'u1', role: 'User', fullName: ' Nông dân ' } }),
            saveToken: failingSave,
          },
        ),
      ).toEqual({ kind: 'error', error: 'storage' });

      expect(
        await submitLogin(
          { email: 'user@example.com', password: 'secret' },
          {
            apiOrigin: ORIGIN,
            request: async () => jsonRes(200, { token: 'jwt-1', user: { id: 'u1', role: 'User', fullName: ' Nông dân ' } }),
            saveToken,
          },
        ),
      ).toEqual({ kind: 'authenticated', userId: 'u1', fullName: 'Nông dân' });
      expect(saveToken).toHaveBeenCalledWith('jwt-1');
    });

    it('handles registration 400/409 rejection and 500 service error', async () => {
      const saveToken = jest.fn(async () => {});
      expect(
        await submitRegistration(
          { fullName: 'An', email: 'an@example.com', password: 'password1' },
          { apiOrigin: ORIGIN, request: async () => jsonRes(409), saveToken },
        ),
      ).toEqual({ kind: 'error', error: 'registration-rejected' });

      expect(
        await submitRegistration(
          { fullName: 'An', email: 'an@example.com', password: 'password1' },
          { apiOrigin: ORIGIN, request: async () => jsonRes(503), saveToken },
        ),
      ).toEqual({ kind: 'error', error: 'service' });
    });

    it('classifies 429 LOGIN_LOCKED, malformed 429 rate-limited, invalid origin, network, timeout, and cancel', async () => {
      const saveToken = jest.fn(async () => {});

      expect(
        await submitLogin(
          { email: 'a@b.co', password: 'secret' },
          { apiOrigin: 'http://insecure.example.test', allowHttp: false, request: jest.fn(), saveToken },
        ),
      ).toEqual({ kind: 'error', error: 'service' });

      expect(
        await submitLogin(
          { email: 'a@b.co', password: 'secret' },
          { apiOrigin: 'https://user:pass@api.example.test', request: jest.fn(), saveToken },
        ),
      ).toEqual({ kind: 'error', error: 'service' });

      expect(
        await submitLogin(
          { email: 'a@b.co', password: 'secret' },
          {
            apiOrigin: ORIGIN,
            request: async () => jsonRes(429, { code: 'LOGIN_LOCKED', retryAfterSeconds: 180 }),
            saveToken,
          },
        ),
      ).toEqual({ kind: 'error', error: 'login-locked', retryAfterSeconds: 180 });

      expect(
        await submitLogin(
          { email: 'a@b.co', password: 'secret' },
          {
            apiOrigin: ORIGIN,
            request: async () => ({
              status: 429,
              json: async () => {
                throw new Error('bad json');
              },
            }),
            saveToken,
          },
        ),
      ).toEqual({ kind: 'error', error: 'rate-limited' });

      expect(
        await submitLogin(
          { email: 'a@b.co', password: 'secret' },
          {
            apiOrigin: ORIGIN,
            request: async () => {
              throw new Error('ECONNREFUSED');
            },
            saveToken,
          },
        ),
      ).toEqual({ kind: 'error', error: 'network' });

      expect(
        await submitLogin(
          { email: 'a@b.co', password: 'secret' },
          {
            apiOrigin: ORIGIN,
            request: async () => ({
              status: 200,
              json: async () => {
                throw new Error('bad json');
              },
            }),
            saveToken,
          },
        ),
      ).toEqual({ kind: 'error', error: 'service' });

      // Pre-aborted signal
      const pre = new AbortController();
      pre.abort();
      expect(
        await submitLogin(
          { email: 'a@b.co', password: 'secret' },
          { apiOrigin: ORIGIN, signal: pre.signal, request: jest.fn(), saveToken },
        ),
      ).toEqual({ kind: 'cancelled' });

      // Abort during saveAuthenticatedUser
      const mid = new AbortController();
      expect(
        await submitLogin(
          { email: 'a@b.co', password: 'secret' },
          {
            apiOrigin: ORIGIN,
            signal: mid.signal,
            request: async () => {
              const res = jsonRes(200, { token: 'jwt-1', user: { id: 'u1', role: 'User', fullName: 'A' } });
              return {
                status: res.status,
                json: async () => {
                  const data = await res.json();
                  mid.abort();
                  return data;
                },
              };
            },
            saveToken,
          },
        ),
      ).toEqual({ kind: 'cancelled' });

      // Timeout via short timeoutMs
      expect(
        await submitLogin(
          { email: 'a@b.co', password: 'secret' },
          {
            apiOrigin: ORIGIN,
            timeoutMs: 10,
            request: (_url, init) =>
              new Promise((_resolve, reject) => {
                init.signal?.addEventListener('abort', () => reject(new Error('aborted')));
              }),
            saveToken,
          },
        ),
      ).toEqual({ kind: 'error', error: 'timeout' });
    });
  });

  describe('verifyLoginOtp & resendLoginOtp', () => {
    it('validates challengeId/code and handles 400, 500, and 200 authenticated', async () => {
      const saveToken = jest.fn(async () => {});
      expect(await verifyLoginOtp('', '12345678', { apiOrigin: ORIGIN, request: jest.fn(), saveToken })).toEqual({
        kind: 'error',
        error: 'invalid-code',
      });
      expect(await verifyLoginOtp('ch-1', '1234', { apiOrigin: ORIGIN, request: jest.fn(), saveToken })).toEqual({
        kind: 'error',
        error: 'invalid-code',
      });
      expect(
        await verifyLoginOtp('ch-1', '12345678', { apiOrigin: ORIGIN, request: async () => jsonRes(400), saveToken }),
      ).toEqual({ kind: 'error', error: 'invalid-code' });
      expect(
        await verifyLoginOtp('ch-1', '12345678', { apiOrigin: ORIGIN, request: async () => jsonRes(500), saveToken }),
      ).toEqual({ kind: 'error', error: 'service' });
      expect(
        await verifyLoginOtp('ch-1', '12345678', {
          apiOrigin: ORIGIN,
          request: async () => jsonRes(200, { token: 'jwt-otp', user: { id: 'u2', role: 'User', fullName: 'B' } }),
          saveToken,
        }),
      ).toEqual({ kind: 'authenticated', userId: 'u2', fullName: 'B' });
    });

    it('handles resendLoginOtp validation, 400, unchanged challengeId, and success', async () => {
      expect(await resendLoginOtp('  ', { apiOrigin: ORIGIN, request: jest.fn() })).toEqual({
        kind: 'error',
        error: 'resend-rejected',
      });
      expect(await resendLoginOtp('ch-1', { apiOrigin: ORIGIN, request: async () => jsonRes(400) })).toEqual({
        kind: 'error',
        error: 'resend-rejected',
      });
      expect(
        await resendLoginOtp('ch-1', { apiOrigin: ORIGIN, request: async () => jsonRes(200, { challengeId: 'CH-1' }) }),
      ).toEqual({ kind: 'error', error: 'service' });
      expect(
        await resendLoginOtp('ch-1', { apiOrigin: ORIGIN, request: async () => jsonRes(500) }),
      ).toEqual({ kind: 'error', error: 'service' });
      expect(
        await resendLoginOtp('ch-1', { apiOrigin: ORIGIN, request: async () => jsonRes(200, { challengeId: 'ch-2' }) }),
      ).toEqual({ kind: 'resent', challengeId: 'ch-2' });
    });
  });

  describe('requestPasswordReset, verifyPasswordResetCode, resetPassword', () => {
    it('covers validation, 400, 202/204 success, and 500 service errors', async () => {
      expect(await requestPasswordReset(' ', { apiOrigin: ORIGIN, request: jest.fn() })).toEqual({
        kind: 'invalid',
        fields: { email: 'required' },
      });
      expect(await requestPasswordReset('bad', { apiOrigin: ORIGIN, request: jest.fn() })).toEqual({
        kind: 'invalid',
        fields: { email: 'format' },
      });
      expect(await requestPasswordReset('a@b.co', { apiOrigin: ORIGIN, request: async () => jsonRes(400) })).toEqual({
        kind: 'invalid',
        fields: { email: 'format' },
      });
      expect(await requestPasswordReset('A@B.CO', { apiOrigin: ORIGIN, request: async () => jsonRes(202) })).toEqual({
        kind: 'accepted',
        email: 'a@b.co',
      });
      expect(await requestPasswordReset('a@b.co', { apiOrigin: ORIGIN, request: async () => jsonRes(500) })).toEqual({
        kind: 'error',
        error: 'service',
      });

      expect(await verifyPasswordResetCode('abc', { apiOrigin: ORIGIN, request: jest.fn() })).toEqual({
        kind: 'error',
        error: 'invalid-code',
      });
      expect(await verifyPasswordResetCode('12345678', { apiOrigin: ORIGIN, request: async () => jsonRes(400) })).toEqual({
        kind: 'error',
        error: 'invalid-code',
      });
      expect(await verifyPasswordResetCode('12345678', { apiOrigin: ORIGIN, request: async () => jsonRes(204) })).toEqual({
        kind: 'verified',
      });
      expect(await verifyPasswordResetCode('12345678', { apiOrigin: ORIGIN, request: async () => jsonRes(500) })).toEqual({
        kind: 'error',
        error: 'service',
      });

      expect(
        await resetPassword({ code: 'bad', password: '', confirmPassword: '' }, { apiOrigin: ORIGIN, request: jest.fn() }),
      ).toEqual({
        kind: 'invalid',
        fields: { code: 'format', password: 'required', confirmPassword: 'required' },
      });
      expect(
        await resetPassword(
          { code: '12345678', password: '123', confirmPassword: '456' },
          { apiOrigin: ORIGIN, request: jest.fn() },
        ),
      ).toEqual({
        kind: 'invalid',
        fields: { password: 'too-short', confirmPassword: 'mismatch' },
      });
      expect(
        await resetPassword(
          { code: '12345678', password: 'a'.repeat(73), confirmPassword: 'a'.repeat(73) },
          { apiOrigin: ORIGIN, request: jest.fn() },
        ),
      ).toEqual({
        kind: 'invalid',
        fields: { password: 'too-long' },
      });
      expect(
        await resetPassword(
          { code: '12345678', password: 'newPassword1', confirmPassword: 'newPassword1' },
          { apiOrigin: ORIGIN, request: async () => jsonRes(400) },
        ),
      ).toEqual({ kind: 'error', error: 'invalid-code' });
      expect(
        await resetPassword(
          { code: '12345678', password: 'newPassword1', confirmPassword: 'newPassword1' },
          { apiOrigin: ORIGIN, request: async () => jsonRes(204) },
        ),
      ).toEqual({ kind: 'reset' });
      expect(
        await resetPassword(
          { code: '12345678', password: 'newPassword1', confirmPassword: 'newPassword1' },
          { apiOrigin: ORIGIN, request: async () => jsonRes(503) },
        ),
      ).toEqual({ kind: 'error', error: 'service' });
    });
  });

  describe('restoreSession', () => {
    it('covers guest, 401 token clearing, Admin rejection, malformed profile, valid user, network, timeout, and bad origin', async () => {
      const clearToken = jest.fn(async () => {});

      expect(
        await restoreSession({
          apiOrigin: ORIGIN,
          readToken: async () => null,
          clearToken,
          request: jest.fn(),
        }),
      ).toEqual({ status: 'guest' });

      expect(
        await restoreSession({
          apiOrigin: 'http://disallowed.test',
          allowHttp: false,
          readToken: async () => 'jwt',
          clearToken,
          request: jest.fn(),
        }),
      ).toEqual({ status: 'retry', reason: 'unavailable' });

      expect(
        await restoreSession({
          apiOrigin: ORIGIN,
          readToken: async () => 'jwt-expired',
          clearToken,
          request: async () => jsonRes(401),
        }),
      ).toEqual({ status: 'guest' });
      expect(clearToken).toHaveBeenCalledTimes(1);

      expect(
        await restoreSession({
          apiOrigin: ORIGIN,
          readToken: async () => 'jwt',
          clearToken,
          request: async () => jsonRes(500),
        }),
      ).toEqual({ status: 'retry', reason: 'unavailable' });

      expect(
        await restoreSession({
          apiOrigin: ORIGIN,
          readToken: async () => 'jwt',
          clearToken,
          request: async () => jsonRes(200, { id: 'u1', role: 'Admin', fullName: 'Admin' }),
        }),
      ).toEqual({ status: 'unsupported-account' });

      expect(
        await restoreSession({
          apiOrigin: ORIGIN,
          readToken: async () => 'jwt',
          clearToken,
          request: async () => jsonRes(200, { id: '', role: 'User', fullName: 'A' }),
        }),
      ).toEqual({ status: 'retry', reason: 'unavailable' });

      expect(
        await restoreSession({
          apiOrigin: ORIGIN,
          readToken: async () => 'jwt',
          clearToken,
          request: async () => jsonRes(200, { id: 'u1', role: 'User', fullName: '  ' }),
        }),
      ).toEqual({ status: 'retry', reason: 'unavailable' });

      expect(
        await restoreSession({
          apiOrigin: ORIGIN,
          readToken: async () => 'jwt',
          clearToken,
          request: async () => jsonRes(200, { id: 'u1', role: 'User', fullName: ' Minh ' }),
        }),
      ).toEqual({ status: 'user', userId: 'u1', fullName: 'Minh' });

      expect(
        await restoreSession({
          apiOrigin: ORIGIN,
          readToken: async () => 'jwt',
          clearToken,
          request: async () => {
            throw new Error('offline');
          },
        }),
      ).toEqual({ status: 'retry', reason: 'network' });

      expect(
        await restoreSession({
          apiOrigin: ORIGIN,
          timeoutMs: 10,
          readToken: async () => 'jwt',
          clearToken,
          request: (_url, init) =>
            new Promise((_resolve, reject) => {
              init.signal?.addEventListener('abort', () => reject(new Error('timeout')));
            }),
        }),
      ).toEqual({ status: 'retry', reason: 'timeout' });
    });
  });
});
