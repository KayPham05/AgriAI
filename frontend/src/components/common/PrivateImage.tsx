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
const waitingFetches: Array<() => void> = [];

function abortError() {
  return new DOMException('Aborted', 'AbortError');
}

function acquireFetchSlot(signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.reject(abortError());
  if (activeFetches < MAX_CONCURRENT_FETCHES) {
    activeFetches += 1;
    return Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    const grant = () => {
      signal.removeEventListener('abort', onAbort);
      activeFetches += 1;
      resolve();
    };
    const onAbort = () => {
      waitingFetches.splice(waitingFetches.indexOf(grant), 1);
      reject(abortError());
    };
    waitingFetches.push(grant);
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

function releaseFetchSlot() {
  activeFetches -= 1;
  waitingFetches.shift()?.();
}

function retryDelayMs(response: Response) {
  const seconds = Number(response.headers.get('Retry-After'));
  if (!Number.isFinite(seconds) || seconds <= 0) return DEFAULT_RETRY_MS;
  return Math.min(seconds * 1000, MAX_RETRY_MS);
}

function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(abortError());
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(abortError());
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

async function fetchImageBlob(url: string, token: string, signal: AbortSignal): Promise<Blob> {
  for (let attempt = 0; ; attempt += 1) {
    await acquireFetchSlot(signal);
    if (signal.aborted) {
      // Cancelled while the slot was being handed over: give it back before any request starts.
      releaseFetchSlot();
      throw abortError();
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
    await wait(retryDelayMs(response), signal);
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
  const token = use(AuthContext)?.session?.token;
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
    if (!path || !token || !ready) return;
    const imagePath = path;
    const authToken = token;
    const controller = new AbortController();
    let objectUrl: string | undefined;
    async function loadImage() {
      try {
        const blob = await fetchImageBlob(`${apiBase}${imagePath}`, authToken, controller.signal);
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
  }, [path, token, ready]);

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
