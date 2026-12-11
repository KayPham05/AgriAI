import { createContext, createElement, useContext, useState, type ReactNode } from 'react';

import type { PredictionResult } from '@/features/diagnosis/submitPrediction';

export interface SelectedLeafImage {
  uri: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes?: number;
  width?: number;
  height?: number;
}

export type DiagnosisEntry = 'standard' | 'trial';

interface DiagnosisDraftContextValue {
  draft: SelectedLeafImage | null;
  analysisApproved: boolean;
  entry: DiagnosisEntry;
  profileId: string | null;
  lastResult: PredictionResult | null;
  setDraft: (image: SelectedLeafImage, entry?: DiagnosisEntry) => void;
  approveAnalysis: (image: SelectedLeafImage) => void;
  setProfileId: (id: string | null) => void;
  setLastResult: (result: PredictionResult | null) => void;
  clearDraft: () => void;
}

const DiagnosisDraftContext = createContext<DiagnosisDraftContextValue | null>(null);

/** Holds a single selected leaf image and transient result in memory across S11->S12->S13->S14. */
export function DiagnosisDraftProvider({ children }: { children: ReactNode }) {
  const [selection, setSelection] = useState<{ image: SelectedLeafImage; entry: DiagnosisEntry } | null>(null);
  const [approvedImage, setApprovedImage] = useState<SelectedLeafImage | null>(null);
  const [profileId, setProfileId] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<PredictionResult | null>(null);

  function setDraft(image: SelectedLeafImage, entry: DiagnosisEntry = 'standard') {
    if (selection && selection.entry !== entry) {
      setProfileId(null);
      setLastResult(null);
    }
    setApprovedImage(null);
    setSelection({ image, entry });
  }

  function clearDraft() {
    setSelection(null);
    setApprovedImage(null);
    setProfileId(null);
    setLastResult(null);
  }

  return createElement(
    DiagnosisDraftContext.Provider,
    { value: {
      draft: selection?.image ?? null,
      analysisApproved: selection !== null && selection.image === approvedImage,
      entry: selection?.entry ?? 'standard',
      profileId,
      lastResult,
      setDraft,
      approveAnalysis: setApprovedImage,
      setProfileId,
      setLastResult,
      clearDraft,
    } },
    children,
  );
}

export function useDiagnosisDraft() {
  const ctx = useContext(DiagnosisDraftContext);
  if (!ctx) throw new Error('DiagnosisDraftProvider is missing');
  return ctx;
}
