import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

import type { MutationResult } from './predictionDetailApi';
import { UNDO_DURATION_MS } from './screens/HistoryUndoNotice';

type Entry = { id: string; expires: number; phase: 'pending' | 'sending' | 'deleted' };
type Request = (signal: AbortSignal) => Promise<MutationResult>;

interface DeletionState {
  entries: Entry[];
  failure: string | null;
  dismissFailure: () => void;
  schedule: (id: string, request: Request) => void;
  undo: (id: string) => void;
}

const Context = createContext<DeletionState | null>(null);
export const usePredictionDeletion = () => useContext(Context);

/** Scoped to one signed-in owner. A detail screen can unmount while its undo window is open. */
type DeleteJob = {
  expires: number;
  controller: AbortController;
  timer: ReturnType<typeof setTimeout>;
  request: Request;
  result?: Promise<boolean>;
};

interface PredictionDeletionProviderProps {
  children: ReactNode;
  isEndingSession?: boolean;
  registerBeforeSessionEnd?: (flush: () => Promise<boolean>) => () => void;
}

export function PredictionDeletionProvider({
  children, isEndingSession, registerBeforeSessionEnd,
}: PredictionDeletionProviderProps) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [failure, setFailure] = useState<string | null>(null);
  const [jobs] = useState(() => new Map<string, DeleteJob>());
  const mounted = useRef(true);

  const send = useCallback((id: string, job: DeleteJob): Promise<boolean> => {
    if (job.result) return job.result;
    clearTimeout(job.timer);
    setEntries(current => current.map(entry => entry.id === id ? { ...entry, phase: 'sending' } : entry));
    job.result = (async () => {
      let deleted = false;
      try {
        const result = await job.request(job.controller.signal);
        deleted = result.kind === 'ok' || result.kind === 'not-found';
      } catch {
        // Restore the row on transport errors as well as rejected responses.
      }
      if (!mounted.current || job.controller.signal.aborted) return false;
      jobs.delete(id);
      if (deleted) {
        setEntries(current => current.map(entry => entry.id === id ? { ...entry, phase: 'deleted' } : entry));
      } else {
        setEntries(current => current.filter(entry => entry.id !== id));
        setFailure('Chưa thể xóa kết quả. Bạn có thể mở lại kết quả để thử lại.');
      }
      return deleted;
    })();
    return job.result;
  }, [jobs]);

  useEffect(() => registerBeforeSessionEnd?.(async () => {
    const results = await Promise.all(Array.from(jobs, ([id, job]) => send(id, job)));
    return results.every(Boolean);
  }), [jobs, registerBeforeSessionEnd, send]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      for (const job of jobs.values()) {
        clearTimeout(job.timer);
        job.controller.abort();
      }
      jobs.clear();
    };
  }, [jobs]);

  function undo(id: string) {
    const job = jobs.get(id);
    if (!job || job.result || Date.now() >= job.expires) return;
    clearTimeout(job.timer);
    jobs.delete(id);
    setEntries(current => current.filter(entry => entry.id !== id));
  }

  function schedule(id: string, request: Request) {
    if (isEndingSession || jobs.has(id) || entries.some(entry => entry.id === id)) return;
    const expires = Date.now() + UNDO_DURATION_MS;
    const job: DeleteJob = {
      expires,
      controller: new AbortController(),
      request,
      timer: setTimeout(() => { void send(id, job); }, UNDO_DURATION_MS),
    };
    jobs.set(id, job);
    setEntries(current => [...current, { id, expires, phase: 'pending' }]);
  }

  return <Context.Provider value={{ entries, failure, dismissFailure: () => setFailure(null), schedule, undo }}>
    {children}
  </Context.Provider>;
}
