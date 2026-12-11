import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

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
export function PredictionDeletionProvider({ children }: { children: ReactNode }) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [failure, setFailure] = useState<string | null>(null);
  const [jobs] = useState(() => new Map<string, {
    expires: number;
    controller: AbortController;
    timer: ReturnType<typeof setTimeout>;
    request: Request;
    phase: 'pending' | 'sending';
  }>());
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      for (const job of jobs.values()) {
        clearTimeout(job.timer);
        if (job.phase === 'pending') {
          job.phase = 'sending';
          // Flush confirmed deletions before the signed-in owner scope unmounts (e.g. sign-out).
          void job.request(new AbortController().signal).catch(() => {});
        }
      }
      jobs.clear();
    };
  }, [jobs]);

  function undo(id: string) {
    const job = jobs.get(id);
    if (!job || Date.now() >= job.expires) return;
    clearTimeout(job.timer);
    jobs.delete(id);
    setEntries(current => current.filter(entry => entry.id !== id));
  }

  function schedule(id: string, request: Request) {
    if (jobs.has(id) || entries.some(entry => entry.id === id)) return;
    const expires = Date.now() + UNDO_DURATION_MS;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      const currentJob = jobs.get(id);
      if (currentJob) currentJob.phase = 'sending';
      setEntries(current => current.map(entry => entry.id === id ? { ...entry, phase: 'sending' } : entry));
      let deleted = false;
      try {
        const result = await request(controller.signal);
        deleted = result.kind === 'ok' || result.kind === 'not-found';
      } catch {
        // Restore the original row on transport errors as well as rejected responses.
      }
      if (!mounted.current || controller.signal.aborted) return;
      jobs.delete(id);
      if (deleted) {
        setEntries(current => current.map(entry => entry.id === id ? { ...entry, phase: 'deleted' } : entry));
      } else {
        setEntries(current => current.filter(entry => entry.id !== id));
        setFailure('Chưa thể xóa kết quả. Bạn có thể mở lại kết quả để thử lại.');
      }
    }, UNDO_DURATION_MS);
    jobs.set(id, { timer, controller, expires, request, phase: 'pending' });
    setEntries(current => [...current, { id, expires, phase: 'pending' }]);
  }

  return <Context.Provider value={{ entries, failure, dismissFailure: () => setFailure(null), schedule, undo }}>
    {children}
  </Context.Provider>;
}
