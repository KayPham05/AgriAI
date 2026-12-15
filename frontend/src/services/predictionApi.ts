import { formatDiseaseDisplayName } from '@/lib/diseaseNames';
import { sessionFetch, reportSessionIssue } from './sessionFetch';
import type { DiagnosisResult, RecommendedMedicine, TopPrediction } from '../types';
import type { DiseaseDto, PlantDto } from './catalogApi';
import {
  isDiagnosisIssueCode,
  type DiagnosisIssueCode,
} from '@/features/diagnosis/diagnosisIssues';

export class PredictionApiError extends Error {
  constructor(
    message: string,
    public readonly code: DiagnosisIssueCode = 'SERVER_TIMEOUT_OR_ERROR',
  ) {
    super(message);
    this.name = 'PredictionApiError';
  }
}

function getPredictionError(body: unknown, status: number): PredictionApiError {
  const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  const code = record.code ?? record.errorCode;
  return new PredictionApiError(
    getBackendError(body, status),
    isDiagnosisIssueCode(code) ? code : undefined,
  );
}

interface PlantDiseaseDto {
  id: string;
  plantId: string;
  diseaseId: string;
  className: string;
  classIndex: number;
  isActive: boolean;
  plant: PlantDto;
  disease: DiseaseDto;
}

interface PredictionDetailDto {
  classIndex: number;
  className: string;
  confidence: number;
  plantDisease: PlantDiseaseDto | null;
}

interface PredictionResultDto {
  agriculturalProfileId?: string | null;
  id: string;
  imagePath: string;
  imagePublicId: string | null;
  predictedPlantDisease: PlantDiseaseDto;
  confidence: number;
  predictionDetails: PredictionDetailDto[];
  createdAt: string;
  guestToken?: string | null;
  guestExpiresAt?: string | null;
  recommendedMedicines?: unknown;
}

interface PredictionHistoryDto {
  agriculturalProfileId?: string | null;
  id: string;
  imagePath: string;
  plantName: string;
  plantVietnameseName: string;
  diseaseName: string;
  diseaseVietnameseName: string;
  confidence: number;
  createdAt: string;
}

interface PagedResult<T> {
  items: T[];
  pageNumber: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  hasPreviousPage: boolean;
  hasNextPage: boolean;
}

export interface PredictionResponse {
  dto: PredictionResultDto;
  diagnosis: DiagnosisResult;
  crop: string;
  disease: string;
  confidence: number;
}

interface PredictionOptions {
  token?: string;
  agriculturalProfileId?: string;
  signal?: AbortSignal;
  onUploadProgress?: (percentage: number) => void;
  onUploadComplete?: () => void;
}

const configuredBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, '') ?? '';
const predictionUrl = `${configuredBaseUrl}/api/predictions`;

function isHealthyLabel(label: string): boolean {
  const normalized = label.toLocaleLowerCase('vi');
  return (
    normalized.includes('healthy') ||
    normalized.includes('khỏe') ||
    normalized.includes('khoe_manh')
  );
}

// The catalog's condition type decides, since display names can be edited or left empty.
// Older snapshots without it fall back to the canonical class and disease names.
function isHealthyPair(pair: PlantDiseaseDto | null, className: string, label: string): boolean {
  const condition = pair?.disease.conditionType;
  if (condition && condition !== 'Unknown') return condition === 'Healthy';
  return [className, pair?.disease.name ?? '', label].some(isHealthyLabel);
}

function getConfidenceCategory(confidence: number): DiagnosisResult['confidenceCategory'] {
  if (confidence >= 0.85) return 'Độ tin cậy cao';
  if (confidence >= 0.6) return 'Độ tin cậy trung bình';
  return 'Độ tin cậy thấp';
}

function formatTimestamp(value: string): string {
  return new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(value));
}

function mapTopPredictions(
  details: PredictionDetailDto[],
  fallbackLabel: string,
  fallbackConfidence: number,
  fallbackIsHealthy: boolean,
): TopPrediction[] {
  if (details.length === 0) {
    return [
      {
        label: fallbackLabel,
        confidence: fallbackConfidence,
        isHealthy: fallbackIsHealthy,
      },
    ];
  }
  return details.map((detail) => {
    const rawLabel =
      detail.plantDisease?.disease.vietnameseName ??
      detail.plantDisease?.disease.name ??
      detail.className;
    const label = formatDiseaseDisplayName(rawLabel) || rawLabel;
    const plant = detail.plantDisease?.plant.vietnameseName ?? detail.plantDisease?.plant.name;
    return {
      className: detail.className,
      plant,
      label,
      confidence: detail.confidence,
      isHealthy: isHealthyPair(detail.plantDisease, detail.className, label),
    };
  });
}

const medicineTextFields = [
  'productName',
  'activeIngredient',
  'targetUse',
  'sourceUrl',
  'safetyWarning',
  'labelReference',
  'labelDirections',
] as const;

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === 'string' && value !== '';

// A malformed medicine item must never break the result screen.
export function mapRecommendedMedicines(value: unknown): RecommendedMedicine[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item): RecommendedMedicine[] => {
    if (!item || typeof item !== 'object') return [];
    const record = item as Record<string, unknown>;
    if (medicineTextFields.some((field) => typeof record[field] !== 'string')) return [];
    // The ids form the list key, so an item without both would collide with another.
    if (!isNonEmptyString(record.medicineId) || !isNonEmptyString(record.plantDiseaseId)) return [];
    const hasImageUrlField = Object.hasOwn(record, 'imageUrl');
    const normalizedImageUrl =
      typeof record.imageUrl === 'string' && record.imageUrl.trim() !== ''
        ? record.imageUrl.trim()
        : null;
    return [
      {
        medicineId: record.medicineId,
        plantDiseaseId: record.plantDiseaseId,
        productName: record.productName as string,
        activeIngredient: record.activeIngredient as string,
        targetUse: record.targetUse as string,
        sourceUrl: record.sourceUrl as string,
        safetyWarning: record.safetyWarning as string,
        labelReference: record.labelReference as string,
        labelDirections: record.labelDirections as string,
        ...(hasImageUrlField ? { imageUrl: normalizedImageUrl } : {}),
      },
    ];
  });
}

export function mapPredictionResult(dto: PredictionResultDto): DiagnosisResult {
  const plant = dto.predictedPlantDisease.plant;
  const disease = dto.predictedPlantDisease.disease;
  const plantLabel = plant.vietnameseName ?? plant.name;
  const rawDiseaseLabel = disease.vietnameseName ?? disease.name;
  const diseaseLabel = formatDiseaseDisplayName(rawDiseaseLabel) || rawDiseaseLabel;
  const isHealthy = isHealthyPair(
    dto.predictedPlantDisease,
    dto.predictedPlantDisease.className,
    diseaseLabel,
  );

  return {
    id: dto.id,
    agriculturalProfileId: dto.agriculturalProfileId,
    timestamp: formatTimestamp(dto.createdAt),
    plant: plantLabel,
    scientificName: plant.scientificName ?? undefined,
    prediction: diseaseLabel,
    plantId: plant.id,
    diseaseId: disease.id,
    recommendedMedicines: mapRecommendedMedicines(dto.recommendedMedicines),
    diseaseGuidance: {
      description: disease.description,
      symptoms: disease.symptoms,
      treatment: disease.treatment,
    },
    confidence: dto.confidence,
    confidenceCategory: getConfidenceCategory(dto.confidence),
    top_predictions: mapTopPredictions(
      dto.predictionDetails,
      diseaseLabel,
      dto.confidence,
      isHealthy,
    ),
    originalImageUrl: dto.imagePath,
    gradcam_url: '',
    severity: null,
    isHealthy,
    modelVersion: 'convnext-tiny-backend',
  };
}

function mapHistoryItem(item: PredictionHistoryDto): DiagnosisResult {
  const plantLabel = item.plantVietnameseName || item.plantName;
  const rawDiseaseLabel = item.diseaseVietnameseName || item.diseaseName;
  const diseaseLabel = formatDiseaseDisplayName(rawDiseaseLabel) || rawDiseaseLabel;
  return {
    id: item.id,
    agriculturalProfileId: item.agriculturalProfileId,
    timestamp: formatTimestamp(item.createdAt),
    plant: plantLabel,
    prediction: diseaseLabel,
    confidence: item.confidence,
    confidenceCategory: getConfidenceCategory(item.confidence),
    top_predictions: [
      {
        plant: plantLabel,
        label: diseaseLabel,
        confidence: item.confidence,
        isHealthy: isHealthyLabel(diseaseLabel),
      },
    ],
    originalImageUrl: item.imagePath,
    gradcam_url: '',
    severity: null,
    isHealthy: isHealthyLabel(item.diseaseName) || isHealthyLabel(diseaseLabel),
    modelVersion: 'convnext-tiny-backend',
  };
}

function getBackendError(body: unknown, status: number): string {
  if (body && typeof body === 'object') {
    const message =
      (body as { message?: unknown; detail?: unknown }).message ??
      (body as { detail?: unknown }).detail;
    if (typeof message === 'string') return message;
  }
  return `Backend trả về lỗi ${status}.`;
}

async function authenticatedRequest<T>(
  path: string,
  token: string,
  init?: RequestInit,
): Promise<T> {
  const response = await sessionFetch(`${predictionUrl}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, ...init?.headers },
  });
  const body = (await response.json().catch(() => null)) as unknown;
  if (!response.ok) throw getPredictionError(body, response.status);
  return body as T;
}

export function createPrediction(
  image: File,
  options: PredictionOptions = {},
): Promise<PredictionResponse> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let settled = false;

    const finish = (
      ...outcome: [error: Error] | [error: undefined, result: PredictionResponse]
    ) => {
      const [error, result] = outcome;
      if (settled) return;
      settled = true;
      options.signal?.removeEventListener('abort', abortRequest);
      if (error) reject(error);
      else resolve(result);
    };
    const abortRequest = () => xhr.abort();

    xhr.open('POST', predictionUrl);
    xhr.responseType = 'json';
    xhr.timeout = 60000;
    if (options.token) xhr.setRequestHeader('Authorization', `Bearer ${options.token}`);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable)
        options.onUploadProgress?.(Math.round((event.loaded / event.total) * 100));
    };
    xhr.upload.onload = () => options.onUploadComplete?.();
    xhr.onerror = () =>
      finish(new PredictionApiError('Không thể kết nối backend. Hãy kiểm tra máy chủ và thử lại.'));
    xhr.ontimeout = () =>
      finish(new PredictionApiError('Yêu cầu quá thời gian chờ. Vui lòng thử lại.'));
    xhr.onabort = () => finish(new Error('Yêu cầu đã được hủy.'));
    xhr.onload = () => {
      const body = xhr.response as unknown;
      reportSessionIssue(xhr.status, body, options.token);
      if (xhr.status < 200 || xhr.status >= 300) {
        finish(getPredictionError(body, xhr.status));
        return;
      }
      const dto = body as PredictionResultDto;
      if (
        !dto?.id ||
        typeof dto.imagePath !== 'string' ||
        !dto.predictedPlantDisease?.plant ||
        !dto.predictedPlantDisease?.disease ||
        !Array.isArray(dto.predictionDetails) ||
        typeof dto.createdAt !== 'string' ||
        !Number.isFinite(Date.parse(dto.createdAt)) ||
        !Number.isFinite(dto.confidence) ||
        dto.confidence < 0 ||
        dto.confidence > 1
      ) {
        finish(new Error('Phản hồi từ backend không đúng contract PredictionResultDto.'));
        return;
      }
      const diagnosis = mapPredictionResult(dto);
      finish(undefined, {
        dto,
        diagnosis,
        crop: diagnosis.plant,
        disease: diagnosis.prediction,
        confidence: diagnosis.confidence,
      });
    };

    if (options.signal?.aborted) {
      finish(new Error('Yêu cầu đã được hủy.'));
      return;
    }
    options.signal?.addEventListener('abort', abortRequest, { once: true });
    const form = new FormData();
    form.append('file', image, image.name);
    if (options.agriculturalProfileId) {
      form.append('agriculturalProfileId', options.agriculturalProfileId);
    }
    xhr.send(form);
  });
}

export async function getPredictionHistory(token: string): Promise<DiagnosisResult[]> {
  const result = await authenticatedRequest<PagedResult<PredictionHistoryDto>>(
    '?pageNumber=1&pageSize=100',
    token,
  );
  return result.items.map(mapHistoryItem);
}

export async function saveGuestPrediction(
  guestToken: string,
  token: string,
): Promise<PredictionResponse> {
  const dto = await authenticatedRequest<PredictionResultDto>('/guest/save', token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ guestToken }),
  });
  const diagnosis = mapPredictionResult(dto);
  return {
    dto,
    diagnosis,
    crop: diagnosis.plant,
    disease: diagnosis.prediction,
    confidence: dto.confidence,
  };
}

export async function readGuestPredictionImage(
  guestToken: string,
  signal: AbortSignal,
): Promise<Blob> {
  const response = await fetch(`${predictionUrl}/guest/image`, {
    headers: { 'X-Guest-Prediction': guestToken },
    cache: 'no-store',
    signal,
  });
  if (!response.ok)
    throw new Error(
      'Ảnh tạm đã hết hạn hoặc không còn khả dụng. Bạn vẫn có thể xem nội dung kết quả trong tab này.',
    );
  return response.blob();
}

export async function getPredictionById(id: string, token: string): Promise<DiagnosisResult> {
  const dto = await authenticatedRequest<PredictionResultDto>(`/${id}`, token);
  return mapPredictionResult(dto);
}

export async function getProfilePredictionHistory(
  profileId: string,
  token: string,
  pageNumber = 1,
): Promise<PagedResult<DiagnosisResult>> {
  const query = new URLSearchParams({
    agriculturalProfileId: profileId,
    pageNumber: String(pageNumber),
    pageSize: '10',
  });
  const result = await authenticatedRequest<PagedResult<PredictionHistoryDto>>(`?${query}`, token);
  return { ...result, items: result.items.map(mapHistoryItem) };
}

export async function assignPredictionProfile(
  id: string,
  profileId: string,
  token: string,
): Promise<void> {
  await authenticatedRequest<unknown>(`/${encodeURIComponent(id)}/agricultural-profile`, token, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ agriculturalProfileId: profileId }),
  });
}

export async function deletePrediction(id: string, token: string): Promise<void> {
  const response = await sessionFetch(`${predictionUrl}/${id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as unknown;
    throw new Error(getBackendError(body, response.status));
  }
}

export async function removePredictionProfile(
  id: string,
  profileId: string,
  token: string,
): Promise<void> {
  await authenticatedRequest<unknown>(
    `/${encodeURIComponent(id)}/agricultural-profile/${encodeURIComponent(profileId)}`,
    token,
    { method: 'DELETE' },
  );
}
