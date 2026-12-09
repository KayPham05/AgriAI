'use client';

import { use, useEffect, useRef, useState } from 'react';
import Image, { type ImageProps } from 'next/image';
import { AuthContext } from '@/providers/AppContexts';

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, '') ?? '';
const protectedPath = /^\/api\/predictions\/[a-f0-9-]{36}\/images\/[a-f0-9-]{36}$/i;
const avatarPath =
  /^\/api\/users\/avatar\/users\/[a-f0-9-]{36}\/avatars\/[a-f0-9-]{36}\.(png|jpe?g)$/i;

// The API allows 8 concurrent /api/predictions* requests per user (StorageTrafficLimits.cs).
const MAX_CONCURRENT_FETCHES = 6;
const MAX_RATE_LIMIT_RETRIES = 3;
const DEFAULT_RETRY_MS = 1000;
const MAX_RETRY_MS = 60_000;
// A stalled request (headers or body) must not hold one of the shared slots forever.
const REQUEST_TIMEOUT_MS = 30_000;
const VIEWPORT_MARGIN = '200px';

let activeFetches = 0;
type WaitingFetch = { account: string; grant: () => void };
const waitingFetches: WaitingFetch[] = [];
// The API counts image quota per user, so a 429 pauses only that account's images until
// Retry-After has passed; other accounts keep using free slots. A timer (not a timestamp)
// keeps this correct under fake test clocks.
const pausedAccounts = new Map<string, { timer: ReturnType<typeof setTimeout>; until: number }>();

function abortError() {
  return new DOMException('Aborted', 'AbortError');
}

function grantWaitingSlots() {
  for (let index = 0; index < waitingFetches.length && activeFetches < MAX_CONCURRENT_FETCHES; ) {
    const waiting = waitingFetches[index];
    if (pausedAccounts.has(waiting.account)) {
      index += 1;
    } else {
      waitingFetches.splice(index, 1);
      waiting.grant();
    }
  }
}

function pauseAccount(account: string, ms: number) {
  // Monotonic clock: a wall-clock change must not shorten or extend a server-requested wait.
  const until = performance.now() + ms;
  const current = pausedAccounts.get(account);
  if (current && until <= current.until) return;
  if (current) clearTimeout(current.timer);
  const timer = setTimeout(() => {
    pausedAccounts.delete(account);
    grantWaitingSlots();
  }, ms);
  pausedAccounts.set(account, { timer, until });
}

function acquireFetchSlot(signal: AbortSignal, account: string): Promise<void> {
  if (signal.aborted) return Promise.reject(abortError());
  // grantWaitingSlots runs on every release and pause expiry, so a free slot means no
  // unpaused request is waiting ahead of this one.
  if (activeFetches < MAX_CONCURRENT_FETCHES && !pausedAccounts.has(account)) {
    activeFetches += 1;
    return Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    const waiting: WaitingFetch = {
      account,
      grant: () => {
        signal.removeEventListener('abort', onAbort);
        activeFetches += 1;
        resolve();
      },
    };
    const onAbort = () => {
      waitingFetches.splice(waitingFetches.indexOf(waiting), 1);
      reject(abortError());
    };
    waitingFetches.push(waiting);
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

function releaseFetchSlot() {
  activeFetches -= 1;
  grantWaitingSlots();
}

function retryDelayMs(response: Response) {
  const seconds = Number(response.headers.get('Retry-After'));
  if (!Number.isFinite(seconds) || seconds <= 0) return DEFAULT_RETRY_MS;
  return Math.min(seconds * 1000, MAX_RETRY_MS);
}

async function fetchImageBlob(
  url: string,
  token: string,
  account: string,
  signal: AbortSignal,
): Promise<Blob> {
  for (let attempt = 0; ; attempt += 1) {
    await acquireFetchSlot(signal, account);
    if (signal.aborted) {
      // Cancelled while the slot was being handed over: give it back before any request starts.
      releaseFetchSlot();
      throw abortError();
    }
    if (pausedAccounts.has(account)) {
      // Another image of this account hit 429 while this slot was being handed over: give the
      // slot back and queue again without spending a retry.
      releaseFetchSlot();
      attempt -= 1;
      continue;
    }
    const request = new AbortController();
    const cancel = () => request.abort();
    signal.addEventListener('abort', cancel, { once: true });
    const timer = setTimeout(cancel, REQUEST_TIMEOUT_MS);
    let response: Response;
    try {
      response = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
        signal: request.signal,
      });
      if (response.ok) return await response.blob();
      // Pause this account before the slot is released, so none of its images slips through.
      if (response.status === 429) pauseAccount(account, retryDelayMs(response));
    } catch (error) {
      // Unmount/src change keeps its AbortError; a timeout or network failure is just unavailable.
      if (signal.aborted) throw error;
      throw new Error('Image unavailable');
    } finally {
      clearTimeout(timer);
      signal.removeEventListener('abort', cancel);
      releaseFetchSlot();
    }
    if (response.status !== 429 || attempt >= MAX_RATE_LIMIT_RETRIES) {
      throw new Error('Image unavailable');
    }
    // Retry by queueing again: the account pause holds this attempt until Retry-After has passed.
  }
}

export function PrivateImage({
  src,
  alt,
  onSettledChange,
  onLoad,
  onError,
  ...props
}: ImageProps & { onSettledChange?: (settled: boolean) => void }) {
  const session = use(AuthContext)?.session;
  const token = session?.token;
  const account = session?.user.id ?? token;
  const path =
    typeof src === 'string' && (protectedPath.test(src) || avatarPath.test(src)) ? src : null;
  const [loaded, setLoaded] = useState<{ path: string; token: string; url: string } | null>(null);
  // Only callers that ask for loading="lazy" wait for the viewport; every other caller (avatar,
  // report preview, modals) keeps loading right away, still through the shared request queue.
  const lazy = props.loading === 'lazy';
  const [nearViewport, setNearViewport] = useState(false);
  const [doneSrc, setDoneSrc] = useState<ImageProps['src'] | null>(null);
  const ready = !lazy || nearViewport;
  const placeholderRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!lazy || !path || !token || nearViewport) return;
    const target = placeholderRef.current;
    if (!target || typeof IntersectionObserver === 'undefined') {
      setNearViewport(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setNearViewport(true);
      },
      { rootMargin: VIEWPORT_MARGIN },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [lazy, path, token, nearViewport]);

  useEffect(() => {
    if (!path || !token || !account || !ready) return;
    const imagePath = path;
    const authToken = token;
    const authAccount = account;
    const controller = new AbortController();
    let objectUrl: string | undefined;
    async function loadImage() {
      try {
        const blob = await fetchImageBlob(
          `${apiBase}${imagePath}`,
          authToken,
          authAccount,
          controller.signal,
        );
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(blob);
        setLoaded({ path: imagePath, token: authToken, url: objectUrl });
      } catch {
        if (!controller.signal.aborted) setLoaded({ path: imagePath, token: authToken, url: '' });
      }
    }
    void loadImage();
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      // Drop this run's result (blob or error) so a returning src never shows a stale state.
      setLoaded(null);
    };
  }, [path, token, account, ready]);

  const loadedForPath = loaded?.path === path && loaded.token === token;
  const imageSrc = path ? (loadedForPath ? loaded.url : '') : src;
  // Settled = nothing left to wait for: a placeholder that is final, or an <img> that fired load/error.
  const settled = imageSrc ? doneSrc === imageSrc : !path || !token || loadedForPath;
  useEffect(() => {
    onSettledChange?.(settled);
    return () => onSettledChange?.(false);
  }, [settled, onSettledChange]);

  if (!imageSrc) {
    const pending = path && token && !(loaded?.path === path && loaded.token === token);
    return (
      <span
        ref={placeholderRef}
        className={`flex items-center justify-center bg-surface-muted text-sm text-muted-foreground ${props.className ?? ''}`}
      >
        {pending ? 'Đang tải ảnh…' : 'Ảnh không còn khả dụng'}
      </span>
    );
  }
  // Load/error handlers are only attached for callers that track settling, so every other
  // caller renders exactly the <img> it did before.
  const settleHandlers = onSettledChange
    ? {
        onLoad: (event: Parameters<NonNullable<ImageProps['onLoad']>>[0]) => {
          setDoneSrc(imageSrc);
          onLoad?.(event);
        },
        onError: (event: Parameters<NonNullable<ImageProps['onError']>>[0]) => {
          setDoneSrc(imageSrc);
          onError?.(event);
        },
      }
    : { onLoad, onError };
  return <Image {...props} {...settleHandlers} src={imageSrc} alt={alt} unoptimized />;
}
