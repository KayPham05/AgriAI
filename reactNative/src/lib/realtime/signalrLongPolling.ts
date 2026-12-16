export type RealtimeScope = 'predictions' | 'notifications' | 'profiles' | 'account' | 'catalog';

const VALID_SCOPES = new Set<string>(['predictions', 'notifications', 'profiles', 'account', 'catalog']);
const RECORD_SEPARATOR = '\x1e';
const HANDSHAKE_PAYLOAD = `{"protocol":"json","version":1}${RECORD_SEPARATOR}`;
const INITIAL_BACKOFF_MS = 1_000;
const MAX_BACKOFF_MS = 15_000;
const MAX_SAME_TOKEN_UNAUTHORIZED_RETRIES = 2;

export type FetchLike = (url: string, init: RequestInit) => Promise<Pick<Response, 'status' | 'text'>>;

export interface SignalRLongPollingOptions {
  apiOrigin: string | undefined;
  allowHttp?: boolean;
  readToken: () => Promise<string | null>;
  request: FetchLike;
  signal: AbortSignal;
  onDataChanged: (scope: RealtimeScope) => void;
  onSessionRevoked?: () => void;
  onUnauthorized?: () => void | Promise<void>;
  delay?: (ms: number, signal: AbortSignal) => Promise<void>;
}

export function resolveHubUrl(apiOrigin: string | undefined, allowHttp: boolean): string | null {
  try {
    const url = new URL(apiOrigin ?? '');
    const supported = url.protocol === 'https:' || (allowHttp && url.protocol === 'http:');
    if (!supported || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
      return null;
    }
    return `${url.origin}/api/session-events`;
  } catch {
    return null;
  }
}

export function parseSignalRFrames(payload: string): {
  scopes: RealtimeScope[];
  sessionRevoked: boolean;
  closed: boolean;
} {
  const scopes: RealtimeScope[] = [];
  let sessionRevoked = false;
  let closed = false;

  for (const raw of payload.split(RECORD_SEPARATOR)) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    try {
      const frame = JSON.parse(trimmed) as {
        type?: number;
        target?: string;
        arguments?: unknown[];
      };
      if (frame.type === 7) {
        closed = true;
      } else if (frame.type === 1 && typeof frame.target === 'string') {
        if (frame.target === 'SessionRevoked') {
          sessionRevoked = true;
        } else if (frame.target === 'DataChanged' && Array.isArray(frame.arguments) && frame.arguments.length > 0) {
          const arg = frame.arguments[0] as Record<string, unknown> | null;
          const scope = typeof arg?.scope === 'string' ? arg.scope.trim().toLowerCase() : '';
          if (VALID_SCOPES.has(scope)) scopes.push(scope as RealtimeScope);
        }
      }
    } catch {
      // Ignore malformed/partial frames safely.
    }
  }

  return { scopes, sessionRevoked, closed };
}

function defaultDelay(ms: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    function onAbort() {
      clearTimeout(timer);
      resolve();
    }
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

/**
 * Lightweight zero-dependency ASP.NET Core SignalR JSON LongPolling client.
 * Keeps Bearer tokens in Authorization headers (never in URLs) and reconnects with backoff.
 */
export async function runSignalRLongPolling(options: SignalRLongPollingOptions): Promise<void> {
  const hubUrl = resolveHubUrl(options.apiOrigin, options.allowHttp === true);
  if (!hubUrl) return;
  const wait = options.delay ?? defaultDelay;
  let backoffMs = INITIAL_BACKOFF_MS;
  let sameTokenUnauthorizedCount = 0;

  async function handleUnauthorized(failedToken: string): Promise<'retry-immediate' | 'retry-backoff' | 'stop'> {
    await options.onUnauthorized?.();
    if (options.signal.aborted) return 'stop';
    const nextToken = await options.readToken();
    if (!nextToken || options.signal.aborted) return 'stop';
    if (nextToken !== failedToken) {
      sameTokenUnauthorizedCount = 0;
      backoffMs = INITIAL_BACKOFF_MS;
      return 'retry-immediate';
    }
    sameTokenUnauthorizedCount += 1;
    return sameTokenUnauthorizedCount <= MAX_SAME_TOKEN_UNAUTHORIZED_RETRIES ? 'retry-backoff' : 'stop';
  }

  while (!options.signal.aborted) {
    const token = await options.readToken();
    if (!token || options.signal.aborted) return;

    const authHeaders: Record<string, string> = {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    };

    let connectionUrl: string | null = null;
    let skipPostLoopBackoff = false;
    try {
      const negotiate = await options.request(`${hubUrl}/negotiate?negotiateVersion=1`, {
        method: 'POST',
        headers: authHeaders,
        credentials: 'omit',
        redirect: 'error',
        signal: options.signal,
      });

      if (options.signal.aborted) return;
      if (negotiate.status === 401 || negotiate.status === 403) {
        const decision = await handleUnauthorized(token);
        if (decision === 'stop') return;
        if (decision === 'retry-immediate') {
          skipPostLoopBackoff = true;
          continue;
        }
        await wait(backoffMs, options.signal);
        backoffMs = Math.min(backoffMs * 2, MAX_BACKOFF_MS);
        continue;
      }
      if (negotiate.status !== 200) {
        await wait(backoffMs, options.signal);
        backoffMs = Math.min(backoffMs * 2, MAX_BACKOFF_MS);
        continue;
      }

      const negotiated = JSON.parse(await negotiate.text()) as {
        connectionToken?: string;
        connectionId?: string;
      };
      const id = negotiated.connectionToken ?? negotiated.connectionId;
      if (!id) {
        await wait(backoffMs, options.signal);
        backoffMs = Math.min(backoffMs * 2, MAX_BACKOFF_MS);
        continue;
      }

      connectionUrl = `${hubUrl}?id=${encodeURIComponent(id)}`;
      const handshake = await options.request(connectionUrl, {
        method: 'POST',
        headers: { ...authHeaders, 'Content-Type': 'text/plain;charset=UTF-8' },
        body: HANDSHAKE_PAYLOAD,
        credentials: 'omit',
        redirect: 'error',
        signal: options.signal,
      });

      if (options.signal.aborted) break;
      if (handshake.status === 401 || handshake.status === 403) {
        const decision = await handleUnauthorized(token);
        if (decision === 'stop') return;
        if (decision === 'retry-immediate') {
          skipPostLoopBackoff = true;
          continue;
        }
        await wait(backoffMs, options.signal);
        backoffMs = Math.min(backoffMs * 2, MAX_BACKOFF_MS);
        continue;
      }
      if (handshake.status < 200 || handshake.status >= 300) {
        await wait(backoffMs, options.signal);
        backoffMs = Math.min(backoffMs * 2, MAX_BACKOFF_MS);
        continue;
      }

      while (!options.signal.aborted) {
        const poll = await options.request(connectionUrl, {
          method: 'GET',
          headers: authHeaders,
          credentials: 'omit',
          redirect: 'error',
          signal: options.signal,
        });

        if (options.signal.aborted) break;
        if (poll.status === 401 || poll.status === 403) {
          const decision = await handleUnauthorized(token);
          if (decision === 'stop') return;
          if (decision === 'retry-immediate') skipPostLoopBackoff = true;
          break;
        }
        if (poll.status === 204) {
          // Server cleanly ended the connection; renegotiate.
          break;
        }
        if (poll.status !== 200) {
          break;
        }

        const body = await poll.text();
        if (options.signal.aborted) break;
        // Reset backoff and unauthorized counter only after an authenticated poll succeeds.
        backoffMs = INITIAL_BACKOFF_MS;
        sameTokenUnauthorizedCount = 0;
        const parsed = parseSignalRFrames(body);
        if (parsed.sessionRevoked) {
          options.onSessionRevoked?.();
          return;
        }
        for (const scope of parsed.scopes) {
          options.onDataChanged(scope);
        }
        if (parsed.closed) break;
      }
    } catch {
      if (options.signal.aborted) break;
    } finally {
      if (connectionUrl && options.signal.aborted) {
        // Best-effort disconnect notification to release server hold promptly.
        void options.request(connectionUrl, {
          method: 'DELETE',
          headers: authHeaders,
          credentials: 'omit',
          redirect: 'error',
        }).catch(() => {});
      }
    }

    if (!options.signal.aborted && !skipPostLoopBackoff) {
      await wait(backoffMs, options.signal);
      backoffMs = Math.min(backoffMs * 2, MAX_BACKOFF_MS);
    }
  }
}
