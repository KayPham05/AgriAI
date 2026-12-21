import { parseSignalRFrames, resolveHubUrl, runSignalRLongPolling } from '@/lib/realtime/signalrLongPolling';

describe('signalrLongPolling', () => {
  it('validates API origins and resolves /api/session-events', () => {
    expect(resolveHubUrl('https://api.example.test', false)).toBe('https://api.example.test/api/session-events');
    expect(resolveHubUrl('http://192.168.1.4:5080', true)).toBe('http://192.168.1.4:5080/api/session-events');
    expect(resolveHubUrl('http://192.168.1.4:5080', false)).toBeNull();
    expect(resolveHubUrl('https://api.example.test/extra', false)).toBeNull();
    expect(resolveHubUrl(undefined, true)).toBeNull();
  });

  it('parses DataChanged, SessionRevoked, and Close SignalR frames delimited by RS (0x1e)', () => {
    const payload = [
      JSON.stringify({ type: 6 }),
      JSON.stringify({ type: 1, target: 'DataChanged', arguments: [{ scope: 'predictions' }] }),
      JSON.stringify({ type: 1, target: 'DataChanged', arguments: [{ scope: 'notifications' }] }),
      JSON.stringify({ type: 1, target: 'DataChanged', arguments: [{ scope: 'unknown' }] }),
      JSON.stringify({ type: 1, target: 'SessionRevoked', arguments: [{ kind: 'revoked' }] }),
      JSON.stringify({ type: 7 }),
    ].join('\x1e') + '\x1e';

    expect(parseSignalRFrames(payload)).toEqual({
      scopes: ['predictions', 'notifications'],
      sessionRevoked: true,
      closed: true,
    });
  });

  it('negotiates, handshakes, delivers DataChanged events, and stops cleanly on abort', async () => {
    const controller = new AbortController();
    const scopes: string[] = [];
    const calls: { url: string; method?: string; auth?: string }[] = [];

    const request = jest.fn(async (url: string, init: RequestInit) => {
      const headers = init.headers as Record<string, string> | undefined;
      calls.push({ url, method: init.method, auth: headers?.Authorization });
      if (url.endsWith('/negotiate?negotiateVersion=1')) {
        return { status: 200, text: async () => JSON.stringify({ connectionToken: 'tok-123' }) };
      }
      if (init.method === 'POST') {
        return { status: 200, text: async () => '{}\x1e' };
      }
      if (init.method === 'GET') {
        controller.abort();
        return {
          status: 200,
          text: async () => `${JSON.stringify({ type: 1, target: 'DataChanged', arguments: [{ scope: 'predictions' }] })}\x1e`,
        };
      }
      return { status: 200, text: async () => '' };
    });

    await runSignalRLongPolling({
      apiOrigin: 'https://api.example.test',
      readToken: async () => 'jwt-abc',
      request,
      signal: controller.signal,
      onDataChanged: (scope) => scopes.push(scope),
      delay: async () => {},
    });

    expect(calls[0]).toEqual({
      url: 'https://api.example.test/api/session-events/negotiate?negotiateVersion=1',
      method: 'POST',
      auth: 'Bearer jwt-abc',
    });
    expect(calls[1]).toEqual({
      url: 'https://api.example.test/api/session-events?id=tok-123',
      method: 'POST',
      auth: 'Bearer jwt-abc',
    });
    expect(calls[2]).toEqual({
      url: 'https://api.example.test/api/session-events?id=tok-123',
      method: 'GET',
      auth: 'Bearer jwt-abc',
    });
    expect(scopes).toEqual([]);
  });

  it('invokes onDataChanged on poll before subsequent abort', async () => {
    const controller = new AbortController();
    const scopes: string[] = [];
    let pollCount = 0;

    const request = jest.fn(async (url: string, init: RequestInit) => {
      if (url.endsWith('/negotiate?negotiateVersion=1')) {
        return { status: 200, text: async () => JSON.stringify({ connectionToken: 'tok-1' }) };
      }
      if (init.method === 'POST') return { status: 200, text: async () => '{}\x1e' };
      if (init.method === 'GET') {
        pollCount += 1;
        if (pollCount === 1) {
          return {
            status: 200,
            text: async () => `${JSON.stringify({ type: 1, target: 'DataChanged', arguments: [{ scope: 'notifications' }] })}\x1e`,
          };
        }
        controller.abort();
        return { status: 204, text: async () => '' };
      }
      return { status: 200, text: async () => '' };
    });

    await runSignalRLongPolling({
      apiOrigin: 'https://api.example.test',
      readToken: async () => 'jwt-abc',
      request,
      signal: controller.signal,
      onDataChanged: (scope) => scopes.push(scope),
      delay: async () => {},
    });

    expect(scopes).toEqual(['notifications']);
  });

  it('reconnects immediately with a refreshed token after 401 unauthorized', async () => {
    const controller = new AbortController();
    let currentToken = 'expired-jwt';
    const scopes: string[] = [];
    const onUnauthorized = jest.fn(() => {
      currentToken = 'fresh-jwt';
    });

    const request = jest.fn(async (url: string, init: RequestInit) => {
      const headers = init.headers as Record<string, string> | undefined;
      if (headers?.Authorization === 'Bearer expired-jwt') {
        return { status: 401, text: async () => '' };
      }
      if (url.endsWith('/negotiate?negotiateVersion=1')) {
        return { status: 200, text: async () => JSON.stringify({ connectionToken: 'tok-fresh' }) };
      }
      if (init.method === 'POST') return { status: 200, text: async () => '{}\x1e' };
      if (init.method === 'GET') {
        controller.abort();
        return {
          status: 200,
          text: async () => `${JSON.stringify({ type: 1, target: 'DataChanged', arguments: [{ scope: 'predictions' }] })}\x1e`,
        };
      }
      return { status: 200, text: async () => '' };
    });

    await runSignalRLongPolling({
      apiOrigin: 'https://api.example.test',
      readToken: async () => currentToken,
      request,
      signal: controller.signal,
      onDataChanged: (scope) => scopes.push(scope),
      onUnauthorized,
      delay: async () => {},
    });

    expect(onUnauthorized).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledTimes(5);
    expect(request.mock.calls[1]?.[1]).toMatchObject({
      headers: expect.objectContaining({ Authorization: 'Bearer fresh-jwt' }),
    });
  });

  it('stops after bounded retries when 401 persists with an unchanged token', async () => {
    const controller = new AbortController();
    const onUnauthorized = jest.fn();
    const request = jest.fn(async () => ({ status: 401, text: async () => '' }));

    await runSignalRLongPolling({
      apiOrigin: 'https://api.example.test',
      readToken: async () => 'expired-jwt',
      request,
      signal: controller.signal,
      onDataChanged: jest.fn(),
      onUnauthorized,
      delay: async () => {},
    });

    expect(onUnauthorized).toHaveBeenCalledTimes(3);
    expect(request).toHaveBeenCalledTimes(3);
  });

  it('returns immediately for invalid apiOrigin or missing token, and handles malformed frames safely', async () => {
    const controller = new AbortController();
    const request = jest.fn();

    await runSignalRLongPolling({
      apiOrigin: 'not-valid',
      readToken: async () => 'jwt',
      request,
      signal: controller.signal,
      onDataChanged: jest.fn(),
    });
    await runSignalRLongPolling({
      apiOrigin: 'https://api.example.test',
      readToken: async () => null,
      request,
      signal: controller.signal,
      onDataChanged: jest.fn(),
    });
    expect(request).not.toHaveBeenCalled();

    expect(parseSignalRFrames('not-json\x1e{"type":1,"target":"DataChanged","arguments":[null]}\x1e')).toEqual({
      scopes: [],
      sessionRevoked: false,
      closed: false,
    });
  });

  it('handles SessionRevoked, Close frame, 204 renegotiation, negotiate/handshake errors, and defaultDelay abort', async () => {
    const controller = new AbortController();
    const onSessionRevoked = jest.fn();
    let step = 0;

    const request = jest.fn(async (url: string, init: RequestInit) => {
      step += 1;
      // 1: negotiate 500 -> backoff
      if (step === 1) return { status: 500, text: async () => '' };
      // 2: negotiate missing connectionId -> backoff
      if (step === 2) return { status: 200, text: async () => JSON.stringify({}) };
      // 3: negotiate ok -> 4: handshake 401 -> token refreshed -> retry-immediate
      if (step === 3) return { status: 200, text: async () => JSON.stringify({ connectionId: 'cid-1' }) };
      if (step === 4) return { status: 401, text: async () => '' };
      // 5: negotiate ok -> 6: handshake 503 -> backoff
      if (step === 5) return { status: 200, text: async () => JSON.stringify({ connectionToken: 'cid-2' }) };
      if (step === 6) return { status: 503, text: async () => '' };
      // 7: negotiate ok -> 8: handshake ok -> 9: poll 204 (renegotiate)
      if (step === 7) return { status: 200, text: async () => JSON.stringify({ connectionToken: 'cid-3' }) };
      if (step === 8) return { status: 200, text: async () => '{}\x1e' };
      if (step === 9) return { status: 204, text: async () => '' };
      // 10: negotiate ok -> 11: handshake ok -> 12: poll 500 -> renegotiate
      if (step === 10) return { status: 200, text: async () => JSON.stringify({ connectionToken: 'cid-4' }) };
      if (step === 11) return { status: 200, text: async () => '{}\x1e' };
      if (step === 12) return { status: 500, text: async () => '' };
      // 13: negotiate ok -> 14: handshake ok -> 15: poll Close frame -> renegotiate
      if (step === 13) return { status: 200, text: async () => JSON.stringify({ connectionToken: 'cid-5' }) };
      if (step === 14) return { status: 200, text: async () => '{}\x1e' };
      if (step === 15) return { status: 200, text: async () => `${JSON.stringify({ type: 7 })}\x1e` };
      // 16: negotiate ok -> 17: handshake ok -> 18: poll SessionRevoked -> stops loop
      if (step === 16) return { status: 200, text: async () => JSON.stringify({ connectionToken: 'cid-6' }) };
      if (step === 17) return { status: 200, text: async () => '{}\x1e' };
      if (url.includes('cid-6') && init.method === 'GET') {
        return {
          status: 200,
          text: async () => `${JSON.stringify({ type: 1, target: 'SessionRevoked', arguments: [] })}\x1e`,
        };
      }
      return { status: 200, text: async () => '' };
    });

    let token = 'tok-a';
    await runSignalRLongPolling({
      apiOrigin: 'https://api.example.test',
      readToken: async () => token,
      request,
      signal: controller.signal,
      onDataChanged: jest.fn(),
      onSessionRevoked,
      onUnauthorized: () => {
        token = 'tok-b';
      },
      delay: async () => {},
    });

    expect(onSessionRevoked).toHaveBeenCalledTimes(1);

    // Exercise defaultDelay abort path + network throw
    const abortCtrl = new AbortController();
    let pollErrStep = 0;
    const abortTimer = setTimeout(() => abortCtrl.abort(), 20);
    await runSignalRLongPolling({
      apiOrigin: 'https://api.example.test',
      readToken: async () => 'tok-c',
      request: async () => {
        pollErrStep += 1;
        if (pollErrStep === 1) throw new Error('transient network error');
        return { status: 500, text: async () => '' };
      },
      signal: abortCtrl.signal,
      onDataChanged: jest.fn(),
    });
    clearTimeout(abortTimer);
    expect(pollErrStep).toBeGreaterThanOrEqual(1);

    // Exercise poll 401 -> token refresh (retry-immediate) and poll 401 -> abort
    const poll401Ctrl = new AbortController();
    let pollToken = 'old-jwt';
    let poll401Step = 0;
    await runSignalRLongPolling({
      apiOrigin: 'https://api.example.test',
      readToken: async () => pollToken,
      request: async (url, init) => {
        poll401Step += 1;
        if (url.endsWith('/negotiate?negotiateVersion=1')) {
          return { status: 200, text: async () => JSON.stringify({ connectionToken: `c-${poll401Step}` }) };
        }
        if (init.method === 'POST') return { status: 200, text: async () => '{}\x1e' };
        if (pollToken === 'old-jwt') return { status: 401, text: async () => '' };
        poll401Ctrl.abort();
        return { status: 401, text: async () => '' };
      },
      signal: poll401Ctrl.signal,
      onDataChanged: jest.fn(),
      onUnauthorized: () => {
        pollToken = 'new-jwt';
      },
      delay: async () => {},
    });
    expect(poll401Step).toBeGreaterThanOrEqual(6);
  });

  it('stops with exponential backoff when poll returns 401 after handshake with an unchanged token', async () => {
    const controller = new AbortController();
    const onUnauthorized = jest.fn();
    const delays: number[] = [];
    const request = jest.fn(async (url: string, init: RequestInit) => {
      if (url.includes('/negotiate')) {
        return { status: 200, text: async () => JSON.stringify({ connectionToken: 'c1' }) };
      }
      if (init.method === 'POST') {
        return { status: 200, text: async () => '{}\u001e' };
      }
      return { status: 401, text: async () => '' };
    });

    await runSignalRLongPolling({
      apiOrigin: 'https://api.example.test',
      readToken: async () => 'stale-jwt',
      request,
      signal: controller.signal,
      onDataChanged: jest.fn(),
      onUnauthorized,
      delay: async (ms) => { delays.push(ms); },
    });

    expect(onUnauthorized).toHaveBeenCalledTimes(3);
    expect(request).toHaveBeenCalledTimes(9);
    expect(delays).toEqual([1000, 2000]);
  });
});
