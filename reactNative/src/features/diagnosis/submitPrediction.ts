export interface PlantDiseaseSummary {
  id: string;
  plantId: string;
  plantName?: string | null;
  plantVietnameseName?: string | null;
  diseaseId: string;
  diseaseName?: string | null;
  diseaseVietnameseName?: string | null;
  className?: string | null;
  description?: string | null;
  symptoms?: string | null;
  careInstructions?: string | null;
  prevention?: string | null;
  plant?: {
    id?: string;
    name?: string | null;
    vietnameseName?: string | null;
  } | null;
  disease?: {
    id?: string;
    name?: string | null;
    vietnameseName?: string | null;
    description?: string | null;
    symptoms?: string | null;
    treatment?: string | null;
    prevention?: string | null;
  } | null;
}

export interface PredictionDetailItem {
  classIndex: number;
  className: string;
  confidence: number;
  plantDisease?: PlantDiseaseSummary | null;
}

export interface RecommendedMedicineItem {
  id?: string;
  medicineId?: string;
  name?: string | null;
  productName?: string | null;
  activeIngredient?: string | null;
  usageInstructions?: string | null;
  labelDirections?: string | null;
  warnings?: string | null;
  safetyWarning?: string | null;
  source?: string | null;
  sourceUrl?: string | null;
}

export function resolvePlantDiseaseInfo(pd?: PlantDiseaseSummary | null) {
  return {
    plantName: pd?.plant?.vietnameseName?.trim() || pd?.plant?.name?.trim() || pd?.plantVietnameseName?.trim() || pd?.plantName?.trim() || '',
    diseaseName: pd?.disease?.vietnameseName?.trim() || pd?.disease?.name?.trim() || pd?.diseaseVietnameseName?.trim() || pd?.diseaseName?.trim() || pd?.className?.trim() || '',
    description: pd?.disease?.description?.trim() || pd?.description?.trim() || undefined,
    symptoms: pd?.disease?.symptoms?.trim() || pd?.symptoms?.trim() || undefined,
    careInstructions: pd?.disease?.treatment?.trim() || pd?.careInstructions?.trim() || undefined,
    prevention: pd?.disease?.prevention?.trim() || pd?.prevention?.trim() || undefined,
  };
}

export function resolveMedicineInfo(med: RecommendedMedicineItem, index: number) {
  return {
    key: med.medicineId ?? med.id ?? `med-${index}`,
    name: med.productName?.trim() || med.name?.trim() || 'Thuốc tham khảo',
    activeIngredient: med.activeIngredient?.trim() || undefined,
    usageInstructions: med.labelDirections?.trim() || med.usageInstructions?.trim() || undefined,
    warnings: med.safetyWarning?.trim() || med.warnings?.trim() || undefined,
    source: med.sourceUrl?.trim() || med.source?.trim() || undefined,
  };
}

export function formatPredictionTimestamp(raw?: string | null): string | undefined {
  if (!raw?.trim()) return undefined;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  const dd = String(parsed.getDate()).padStart(2, '0');
  const mm = String(parsed.getMonth() + 1).padStart(2, '0');
  const hh = String(parsed.getHours()).padStart(2, '0');
  const min = String(parsed.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${parsed.getFullYear()} ${hh}:${min}`;
}

export interface PredictionImageItem {
  id: string;
  imagePath?: string | null;
  confidence: number;
  expiresAt: string;
  isExpired: boolean;
}

export interface PredictionResult {
  id: string;
  imagePath: string;
  confidence: number;
  createdAt: string;
  predictedPlantDisease: PlantDiseaseSummary;
  predictionDetails: PredictionDetailItem[];
  images: PredictionImageItem[];
  hasHistoricalSnapshot: boolean;
  warning?: string | null;
  informationPending: boolean;
  medication?: string | null;
  recommendedMedicines: RecommendedMedicineItem[];
  agriculturalProfileId?: string | null;
  guestToken?: string | null;
  guestExpiresAt?: string | null;
}

export type SubmitPredictionResult =
  | { kind: 'succeeded'; result: PredictionResult }
  | { kind: 'unauthorized' }
  | { kind: 'error'; reason: 'network' | 'timeout' | 'service' | 'unsupported-species' }
  | { kind: 'cancelled' };

export interface SubmitPredictionDeps {
  uri: string;
  fileName: string;
  mimeType: string;
  isAuthenticated: boolean;
  profileId?: string | null;
  readToken: () => Promise<string | null>;
  request: (url: string, init: RequestInit) => Promise<Pick<Response, 'status' | 'json'>>;
  apiOrigin: string | undefined;
  allowHttp?: boolean;
  timeoutMs?: number;
  signal?: AbortSignal;
}

const UPLOAD_TIMEOUT_MS = 30_000;

function buildUploadFilePart(uri: string, fileName: string, mimeType: string): unknown {
  try {
    // expo/fetch rejects plain { uri, name, type } objects; expo-file-system's File implements Blob/bytes().
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { File } = require('expo-file-system') as {
      File?: new (uri: string) => Blob & { name?: string; type?: string };
    };
    if (typeof File === 'function') {
      const file = new File(uri);
      if (file && ('bytes' in file || typeof (file as Blob).arrayBuffer === 'function')) {
        return file;
      }
    }
  } catch {
    // Fall back to React Native's { uri, name, type } object when expo-file-system File is unavailable (e.g. Jest).
  }
  return { uri, name: fileName, type: mimeType };
}

function predictionsEndpoint(apiOrigin: string | undefined, allowHttp: boolean): string | null {
  try {
    const url = new URL(apiOrigin ?? '');
    const supported = url.protocol === 'https:' || (allowHttp && url.protocol === 'http:');
    if (!supported || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
      return null;
    }
    return `${url.origin}/api/predictions`;
  } catch {
    return null;
  }
}

/** Uploads one leaf image via multipart/form-data (POST /api/predictions); never auto-retries on timeout. */
export async function submitPrediction(deps: SubmitPredictionDeps): Promise<SubmitPredictionResult> {
  if (deps.signal?.aborted) return { kind: 'cancelled' };
  const url = predictionsEndpoint(deps.apiOrigin, deps.allowHttp === true);
  if (!url) return { kind: 'error', reason: 'service' };

  const headers: Record<string, string> = { Accept: 'application/json' };
  if (deps.isAuthenticated) {
    const token = await deps.readToken();
    if (!token) return { kind: 'unauthorized' };
    headers.Authorization = `Bearer ${token}`;
  }

  const form = new FormData();
  form.append('file', buildUploadFilePart(deps.uri, deps.fileName, deps.mimeType) as Blob);
  if (deps.isAuthenticated && deps.profileId) {
    form.append('agriculturalProfileId', deps.profileId);
  }

  const controller = new AbortController();
  const cancel = () => controller.abort();
  deps.signal?.addEventListener('abort', cancel, { once: true });
  const deadline = setTimeout(cancel, deps.timeoutMs ?? UPLOAD_TIMEOUT_MS);
  const aborted = (): SubmitPredictionResult => (
    deps.signal?.aborted ? { kind: 'cancelled' } : { kind: 'error', reason: 'timeout' }
  );

  try {
    let response: Awaited<ReturnType<SubmitPredictionDeps['request']>>;
    try {
      response = await deps.request(url, {
        method: 'POST',
        headers,
        body: form,
        credentials: 'omit',
        redirect: 'error',
        signal: controller.signal,
      });
    } catch {
      return controller.signal.aborted ? aborted() : { kind: 'error', reason: 'network' };
    }

    if (controller.signal.aborted) return aborted();
    if (response.status === 401) return { kind: 'unauthorized' };
    if (response.status === 422) {
      const body: unknown = await response.json();
      if (controller.signal.aborted) return aborted();
      if (body && typeof body === 'object' && 'code' in body && body.code === 'UNSUPPORTED_SPECIES') {
        return { kind: 'error', reason: 'unsupported-species' };
      }
      return { kind: 'error', reason: 'service' };
    }
    if (response.status !== 200 && response.status !== 201) return { kind: 'error', reason: 'service' };

    const body: unknown = await response.json();
    if (controller.signal.aborted) return aborted();
    if (!body || typeof body !== 'object' || typeof (body as Record<string, unknown>).id !== 'string') {
      return { kind: 'error', reason: 'service' };
    }

    return { kind: 'succeeded', result: body as PredictionResult };
  } catch {
    return controller.signal.aborted ? aborted() : { kind: 'error', reason: 'service' };
  } finally {
    clearTimeout(deadline);
    deps.signal?.removeEventListener('abort', cancel);
  }
}
