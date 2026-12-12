import type React from 'react';
import { PrivateImage } from '@/components/common/PrivateImage';
import { useEffect, useRef, useState } from 'react';
import { useGSAP } from '@gsap/react';
import { gsap } from 'gsap';
import { ArrowRight, ImagePlus, RefreshCw, Upload, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { AnalysisStepper } from '@/components/diagnosis/AnalysisStepper';
import { AnalysisResultCard } from '@/components/diagnosis/AnalysisResultCard';
import { AnalysisIssueNotice } from '@/components/diagnosis/AnalysisIssueNotice';
import { SavePredictionProfileDialog } from '@/components/agricultural-profile/SavePredictionProfileDialog';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  getInputIssue,
  getResolutionIssue,
  getConfidenceIssue,
  getRequestIssue,
  isInputIssue,
  type DiagnosisIssue,
} from '@/features/diagnosis/diagnosisIssues';
import sampleLeaf from '@/assets/diagnosis/ca_chua_chay_la_som.jpg';
import { DIAGNOSIS_SCOPE_NOTICE } from '@/features/diagnosis/diagnosisScope';
import { formatImageSize } from '@/features/diagnosis/formatImageSize';
import {
  createPrediction,
  readGuestPredictionImage,
  saveGuestPrediction,
  type PredictionResponse,
} from '../services/predictionApi';
import {
  clearGuestPredictionDraft,
  readGuestPredictionDraft,
  writeGuestPredictionDraft,
} from '@/features/diagnosis/guestPredictionDraft';
import type { DiagnosisResult, Plant } from '../types';
import type {
  AgriculturalProfile,
  AgriculturalProfileInput,
} from '@/services/agriculturalProfileApi';

gsap.registerPlugin(useGSAP);

type PredictionStatus = 'idle' | 'uploading' | 'analyzing' | 'success' | 'error' | 'attention';

interface DiagnosePageProps {
  authToken?: string;
  onRequestLogin?: () => void;
  onPredictionCreated?: (result: DiagnosisResult) => void;
  embedded?: boolean;
  supportedPlants?: Plant[];
  agriculturalProfiles?: AgriculturalProfile[];
  onCreateAgriculturalProfile?: (input: AgriculturalProfileInput) => Promise<AgriculturalProfile>;
  profileOwnerName?: string;
  onProfileSaved?: (profileId: string, predictionId: string) => void;
}

export const DiagnosePage: React.FC<DiagnosePageProps> = ({
  authToken,
  onRequestLogin,
  onPredictionCreated,
  embedded = false,
  supportedPlants = [],
  agriculturalProfiles = [],
  onCreateAgriculturalProfile,
  profileOwnerName = 'Tài khoản của bạn',
  onProfileSaved,
}) => {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [analysisPreviewUrl, setAnalysisPreviewUrl] = useState<string | null>(null);
  const [resolution, setResolution] = useState('');
  const [status, setStatus] = useState<PredictionStatus>('idle');
  const [progress, setProgress] = useState(0);
  const [prediction, setPrediction] = useState<PredictionResponse | null>(null);
  const [issue, setIssue] = useState<DiagnosisIssue | null>(null);
  const [showComparison, setShowComparison] = useState(false);
  const [showSupported, setShowSupported] = useState(false);
  const [showSaveProfile, setShowSaveProfile] = useState(false);
  const [savedProfileName, setSavedProfileName] = useState<string | null>(null);
  const [guestSaveRequested, setGuestSaveRequested] = useState(false);
  const [savingGuest, setSavingGuest] = useState(false);
  const [guestMessage, setGuestMessage] = useState('');
  const [isSample, setIsSample] = useState(false);
  const [isPreparing, setIsPreparing] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const requestedProfileId =
    typeof window === 'undefined'
      ? null
      : new URLSearchParams(window.location.search).get('profile');
  const selectedAgriculturalProfile = authToken
    ? agriculturalProfiles.find((profile) => profile.id === requestedProfileId)
    : undefined;
  const inputRef = useRef<HTMLInputElement>(null);
  const previewRef = useRef<string | null>(null);
  const requestRef = useRef<AbortController | null>(null);
  const selectionIdRef = useRef(0);
  const pageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const draft = readGuestPredictionDraft();
    if (!draft?.result.dto.guestToken) return;
    setPrediction(draft.result);
    setGuestSaveRequested(draft.saveRequested);
    const confidenceIssue = getConfidenceIssue(draft.result);
    setIssue(confidenceIssue);
    setStatus(confidenceIssue ? 'attention' : 'success');
    const controller = new AbortController();
    const selectionId = selectionIdRef.current;
    readGuestPredictionImage(draft.result.dto.guestToken, controller.signal)
      .then((blob) => {
        if (controller.signal.aborted || selectionId !== selectionIdRef.current) return;
        const url = URL.createObjectURL(blob);
        if (previewRef.current) URL.revokeObjectURL(previewRef.current);
        previewRef.current = url;
        setPreviewUrl(url);
        const extension =
          blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg';
        setSelectedFile(new File([blob], `anh-la-trong-phien.${extension}`, { type: blob.type }));
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted && selectionId === selectionIdRef.current)
          setGuestMessage(error instanceof Error ? error.message : 'Không thể tải lại ảnh tạm.');
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!authToken || !prediction?.dto.guestToken || !guestSaveRequested) return;
    let active = true;
    setSavingGuest(true);
    setGuestMessage('Đang lưu kết quả vào tài khoản...');
    saveGuestPrediction(prediction.dto.guestToken, authToken)
      .then((saved) => {
        if (!active) return;
        setSavingGuest(false);
        clearGuestPredictionDraft();
        selectionIdRef.current += 1;
        if (previewRef.current) URL.revokeObjectURL(previewRef.current);
        previewRef.current = null;
        setPreviewUrl(saved.diagnosis.originalImageUrl);
        setPrediction(saved);
        onPredictionCreated?.(saved.diagnosis);
        setGuestSaveRequested(false);
        setGuestMessage('Đã lưu kết quả vào lịch sử tài khoản.');
      })
      .catch((error: unknown) => {
        if (!active) return;
        setSavingGuest(false);
        setGuestSaveRequested(false);
        if (getRequestIssue(error).code === 'UNSUPPORTED_SPECIES') {
          // An old guest result outside the tomato scope can never be saved; drop it instead of retrying.
          clearGuestPredictionDraft();
          setPrediction(null);
          setIssue({ code: 'UNSUPPORTED_SPECIES' });
          setStatus('error');
          setGuestMessage(
            'Kết quả tạm này không thể lưu vì hệ thống chỉ chẩn đoán lá cà chua. Vui lòng phân tích lại bằng ảnh lá cà chua.',
          );
          return;
        }
        writeGuestPredictionDraft(prediction);
        setGuestMessage(
          error instanceof Error ? error.message : 'Chưa lưu được kết quả. Vui lòng thử lại.',
        );
      });
    return () => {
      active = false;
      setSavingGuest(false);
    };
  }, [authToken, prediction, guestSaveRequested, onPredictionCreated]);

  const requestGuestSave = () => {
    if (!prediction?.dto.guestToken || savingGuest) return;
    writeGuestPredictionDraft(prediction, true);
    setGuestSaveRequested(true);
    if (!authToken) {
      setGuestMessage('Đăng nhập hoặc tạo tài khoản để lưu kết quả vừa kiểm tra.');
      onRequestLogin?.();
    }
  };

  useGSAP(
    () => {
      if (!pageRef.current || typeof window.matchMedia !== 'function') return;
      const root = pageRef.current;
      const tokens = getComputedStyle(root);
      const distance = parseFloat(tokens.getPropertyValue('--analysis-enter-distance'));
      const duration = parseFloat(tokens.getPropertyValue('--analysis-enter-duration'));
      const stagger = parseFloat(tokens.getPropertyValue('--analysis-enter-stagger'));
      if (![distance, duration, stagger].every(Number.isFinite)) return;

      const media = gsap.matchMedia();
      media.add('(prefers-reduced-motion: no-preference)', () => {
        const currentStep = root.querySelector('[aria-current="step"] > span');
        if (currentStep) {
          gsap.fromTo(
            currentStep,
            { y: distance, opacity: 0 },
            {
              y: 0,
              opacity: 1,
              duration,
              ease: 'power2.out',
              clearProps: 'transform,opacity',
            },
          );
        }
        const resultParts = root.querySelectorAll('[data-result-enter]');
        if (resultParts.length) {
          gsap.fromTo(
            resultParts,
            { y: distance, opacity: 0 },
            {
              y: 0,
              opacity: 1,
              duration,
              stagger,
              ease: 'power2.out',
              clearProps: 'transform,opacity',
            },
          );
        }
        if (status === 'idle' && previewUrl) {
          gsap.fromTo(
            '[data-preview-enter]',
            { scale: 0.98, opacity: 0 },
            {
              scale: 1,
              opacity: 1,
              duration,
              ease: 'power2.out',
              clearProps: 'transform,opacity',
            },
          );
        }
      });
      return () => media.revert();
    },
    { scope: pageRef, dependencies: [status, previewUrl], revertOnUpdate: true },
  );

  useEffect(
    () => () => {
      selectionIdRef.current += 1;
      requestRef.current?.abort();
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    },
    [],
  );

  const clearImage = () => {
    clearGuestPredictionDraft();
    setGuestSaveRequested(false);
    setGuestMessage('');
    selectionIdRef.current += 1;
    requestRef.current?.abort();
    requestRef.current = null;
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = null;
    setSelectedFile(null);
    setPreviewUrl(null);
    setAnalysisPreviewUrl(null);
    setResolution('');
    setPrediction(null);
    setShowSaveProfile(false);
    setSavedProfileName(null);
    setIssue(null);
    setShowComparison(false);
    setIsSample(false);
    setProgress(0);
    setIsPreparing(false);
    setStatus('idle');
    if (inputRef.current) inputRef.current.value = '';
  };

  const selectFile = (file: File, sample = false) => {
    if (savingGuest) return;
    clearImage();
    const fileError = getInputIssue(file);
    if (fileError) {
      setIssue(fileError);
      setStatus('error');
      return;
    }

    const selectionId = selectionIdRef.current;
    const url = URL.createObjectURL(file);
    const image = new Image();
    setIsPreparing(true);
    image.onload = () => {
      if (selectionId !== selectionIdRef.current) {
        URL.revokeObjectURL(url);
        return;
      }
      const resolutionIssue = getResolutionIssue(image.naturalWidth, image.naturalHeight);
      if (resolutionIssue) {
        URL.revokeObjectURL(url);
        setIsPreparing(false);
        setIssue(resolutionIssue);
        setStatus('error');
        return;
      }
      previewRef.current = url;
      setIsSample(sample);
      setSelectedFile(file);
      setPreviewUrl(url);
      setResolution(`${image.naturalWidth} × ${image.naturalHeight} px`);
      setIsPreparing(false);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      if (selectionId !== selectionIdRef.current) return;
      setIsPreparing(false);
      setIssue({ code: 'CORRUPTED_OR_LOW_RES' });
      setStatus('error');
    };
    image.src = url;
  };

  const chooseSample = async () => {
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    setIsPreparing(true);
    let timedOut = false;
    const timer = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 15000);
    try {
      const response = await fetch(sampleLeaf.src, { signal: controller.signal });
      if (!response.ok) throw new Error('Không tải được ảnh mẫu. Vui lòng chọn ảnh từ thiết bị.');
      const blob = await response.blob();
      if (controller.signal.aborted) return;
      selectFile(new File([blob], 'anh-la-mau.jpg', { type: 'image/jpeg' }), true);
    } catch (cause) {
      if (controller.signal.aborted && !timedOut) return;
      setIssue(
        getRequestIssue(
          timedOut
            ? new Error('Tải ảnh mẫu quá thời gian chờ. Vui lòng chọn ảnh từ thiết bị.')
            : cause,
        ),
      );
      setStatus('error');
    } finally {
      window.clearTimeout(timer);
      if (requestRef.current === controller) {
        requestRef.current = null;
        if (!controller.signal.aborted || timedOut) setIsPreparing(false);
      }
    }
  };

  const analyze = async () => {
    if (
      !selectedFile ||
      isPreparing ||
      savingGuest ||
      status === 'uploading' ||
      status === 'analyzing'
    )
      return;
    clearGuestPredictionDraft();
    setAnalysisPreviewUrl(previewUrl);
    setGuestSaveRequested(false);
    setGuestMessage('');
    const controller = new AbortController();
    requestRef.current = controller;
    setPrediction(null);
    setShowSaveProfile(false);
    setSavedProfileName(null);
    setIssue(null);
    setShowComparison(false);
    setProgress(0);
    setStatus('uploading');
    try {
      const result = await createPrediction(selectedFile, {
        token: authToken,
        ...(selectedAgriculturalProfile && {
          agriculturalProfileId: selectedAgriculturalProfile.id,
        }),
        signal: controller.signal,
        onUploadProgress: setProgress,
        onUploadComplete: () => {
          if (!controller.signal.aborted) setStatus('analyzing');
        },
      });
      if (controller.signal.aborted) return;
      setPrediction(result);
      if (!authToken && result.dto.guestToken) {
        if (!writeGuestPredictionDraft(result))
          setGuestMessage(
            'Trình duyệt không cho lưu phiên. Kết quả chỉ còn trong trang hiện tại; hãy đăng nhập để lưu trước khi tải lại trang.',
          );
      }
      onPredictionCreated?.(result.diagnosis);
      if (selectedAgriculturalProfile) {
        setSavedProfileName(selectedAgriculturalProfile.name);
        onProfileSaved?.(selectedAgriculturalProfile.id, result.dto.id);
      } else {
        setShowSaveProfile(Boolean(authToken));
      }
      const confidenceIssue = getConfidenceIssue(result);
      setIssue(confidenceIssue);
      setStatus(confidenceIssue ? 'attention' : 'success');
    } catch (cause) {
      if (controller.signal.aborted) return;
      setIssue(getRequestIssue(cause));
      setStatus('error');
    } finally {
      if (requestRef.current === controller) requestRef.current = null;
    }
  };

  const busy = status === 'uploading' || status === 'analyzing' || savingGuest;
  const inputIssue = issue && isInputIssue(issue) ? issue : null;
  const resultIssue = issue && !isInputIssue(issue) ? issue : null;
  const currentStep = busy
    ? 2
    : status === 'success' ||
        resultIssue?.code === 'LOW_CONFIDENCE_SOFTMAX' ||
        resultIssue?.code === 'SERVER_TIMEOUT_OR_ERROR'
      ? 3
      : resultIssue
        ? 2
        : 1;
  const chooseImage = () => inputRef.current?.click();

  return (
    <div
      ref={pageRef}
      className={embedded ? 'min-w-0' : 'mx-auto max-w-7xl px-5 py-10 sm:px-8 lg:px-12'}
    >
      <Input
        ref={inputRef}
        type="file"
        className="sr-only size-px!"
        aria-label="Chọn ảnh lá cây"
        disabled={busy || isPreparing}
        tabIndex={-1}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) selectFile(file);
          e.target.value = '';
        }}
      />
      {!embedded && (
        <h1 className="mb-4 text-4xl font-semibold tracking-tight">Chẩn đoán ảnh lá</h1>
      )}
      {!authToken && (
        <p className="mb-6 text-sm text-muted-foreground">
          Bạn đang kiểm tra lá với tư cách khách. Kết quả chỉ giữ trong phiên tab này; đăng nhập khi
          muốn lưu vào tài khoản. Ảnh tạm có thể lưu tối đa 60 phút, hoặc hết hạn sớm nếu máy chủ
          khởi động lại hay đầy bộ nhớ tạm.
        </p>
      )}
      {selectedAgriculturalProfile && (
        <div className="mb-6 rounded-card border border-border bg-secondary p-5">
          <p className="break-words font-semibold text-primary">
            Đang kiểm tra với hồ sơ “{selectedAgriculturalProfile.name}”.
          </p>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            Kết quả phân tích sẽ tự động được lưu vào hồ sơ này.
          </p>
        </div>
      )}
      {!embedded && (
        <AnalysisStepper
          currentStep={currentStep}
          hasIssue={!!issue}
          hasImage={Boolean(selectedFile) || isPreparing}
        />
      )}
      <div className="grid items-start gap-8 lg:grid-cols-5">
        <section
          data-diagnosis-upload={previewUrl && !prediction ? 'preview' : undefined}
          className="min-w-0 overflow-hidden rounded-card border border-border bg-surface lg:col-span-3"
          aria-label="Tải ảnh lên"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-5">
            <div>
              <h2 className="font-semibold">{previewUrl ? 'Ảnh đã chọn' : 'Ảnh cần phân tích'}</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {DIAGNOSIS_SCOPE_NOTICE} JPG, PNG hoặc WEBP · tối đa 15 MB
              </p>
            </div>
            {previewUrl && (
              <div className="flex gap-1">
                <Button variant="outline" disabled={busy} onClick={() => inputRef.current?.click()}>
                  <RefreshCw />
                  Đổi ảnh
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  disabled={busy}
                  onClick={clearImage}
                  aria-label="Xóa ảnh"
                >
                  <X />
                </Button>
              </div>
            )}
          </div>
          <div data-upload-body className="p-5 sm:p-6">
            {inputIssue && (
              <div className="mb-5">
                <AnalysisIssueNotice issue={inputIssue} onChooseImage={chooseImage} />
              </div>
            )}
            {previewUrl && !prediction ? (
              <div data-upload-preview>
                <div className="relative overflow-hidden rounded-xl" data-leaf-preview={status}>
                  <PrivateImage
                    unoptimized
                    width={640}
                    height={480}
                    data-preview-enter
                    src={previewUrl}
                    alt={`Ảnh xem trước: ${selectedFile?.name ?? 'lá cây'}`}
                    className="aspect-[4/3] w-full rounded-xl bg-surface-muted object-contain"
                  />
                </div>
                <p className="mt-4 break-all text-sm font-medium">{selectedFile?.name}</p>
                {isSample && (
                  <p className="mt-2 text-sm text-warning">
                    Ảnh mẫu lá cà chua. Kết quả chỉ được tạo sau khi bạn nhấn Phân tích ngay.
                  </p>
                )}
                <p className="mt-1 text-sm text-muted-foreground">
                  {resolution} · {formatImageSize(selectedFile?.size ?? 0)}
                </p>
              </div>
            ) : (
              <fieldset
                aria-label="Chọn hoặc thả ảnh lá"
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  const file = e.dataTransfer.files[0];
                  if (file) selectFile(file);
                }}
                className={`flex min-h-80 min-w-0 flex-col items-center justify-center rounded-xl border border-dashed p-6 text-center ${isDragging ? 'border-primary bg-secondary' : 'border-primary/50 bg-surface-muted'}`}
              >
                <ImagePlus className="size-10 text-primary" aria-hidden="true" />
                <h3 className="mt-5 text-lg font-semibold">
                  {isPreparing
                    ? 'Đang kiểm tra ảnh...'
                    : isDragging
                      ? 'Thả ảnh vào đây'
                      : 'Kéo thả ảnh lá vào đây'}
                </h3>
                <p className="mt-2 text-sm text-muted-foreground">
                  Một lá chính, đủ sáng và nhìn rõ bề mặt.
                </p>
                <Button
                  className="mt-5"
                  disabled={busy || isPreparing}
                  onClick={() => inputRef.current?.click()}
                >
                  <Upload />
                  Chọn ảnh
                </Button>
                <Button
                  variant="link"
                  className="mt-2"
                  disabled={isPreparing}
                  onClick={() => void chooseSample()}
                >
                  Chọn mẫu thử
                </Button>
              </fieldset>
            )}
            {selectedFile && (
              <Button
                className="mt-5 w-full"
                size="lg"
                onClick={analyze}
                disabled={busy || isPreparing}
              >
                {busy ? (
                  status === 'uploading' ? (
                    `Đang tải lên... ${progress}%`
                  ) : (
                    'Đang phân tích...'
                  )
                ) : (
                  <>
                    Phân tích ngay <ArrowRight />
                  </>
                )}
              </Button>
            )}
            {prediction?.dto.guestToken && (
              <div className="mt-3 flex flex-col gap-2">
                <Button disabled={busy} onClick={requestGuestSave}>
                  {savingGuest ? 'Đang lưu kết quả...' : 'Lưu kết quả vào tài khoản'}
                </Button>
                {!authToken && (
                  <p className="text-sm text-muted-foreground">
                    Bạn có thể đóng hộp thoại đăng nhập để tiếp tục xem kết quả.
                  </p>
                )}
              </div>
            )}
            {guestMessage && (
              <p role="status" className="mt-3 text-sm text-muted-foreground">
                {guestMessage}
              </p>
            )}
            {authToken && prediction && !prediction.dto.guestToken && (
              <div className="mt-3 grid gap-3">
                {savedProfileName ? (
                  <p role="status" className="text-sm text-primary">
                    Đã lưu kết quả vào hồ sơ “{savedProfileName}”.
                  </p>
                ) : (
                  <Button
                    size="lg"
                    className="h-auto min-h-12 w-full whitespace-normal py-3 text-center"
                    onClick={() => setShowSaveProfile(true)}
                  >
                    Lưu vào hồ sơ nông nghiệp
                  </Button>
                )}
                {showSaveProfile && (
                  <SavePredictionProfileDialog
                    key={prediction.dto.id}
                    predictionId={prediction.dto.id}
                    token={authToken}
                    profiles={agriculturalProfiles}
                    ownerName={profileOwnerName}
                    onCreate={onCreateAgriculturalProfile}
                    onSaved={(profile) => {
                      setSavedProfileName(profile.name);
                      onProfileSaved?.(profile.id, prediction.dto.id);
                    }}
                    onClose={() => setShowSaveProfile(false)}
                  />
                )}
              </div>
            )}
            {status === 'uploading' && (
              <Progress className="mt-4" value={progress} aria-label="Tiến độ tải ảnh" />
            )}
          </div>
        </section>
        <div className="min-w-0 lg:col-span-2">
          <AnalysisResultCard
            analysisResult={prediction}
            hasImage={Boolean(previewUrl)}
            isLoading={busy}
            isUploading={status === 'uploading'}
            issue={resultIssue}
            showComparison={showComparison}
            onChooseImage={chooseImage}
            onChooseSample={() => void chooseSample()}
            onShowSupported={embedded ? undefined : () => setShowSupported(true)}
            onViewComparison={() => setShowComparison(true)}
            onRetry={selectedFile ? analyze : undefined}
            previewUrl={previewUrl ?? analysisPreviewUrl}
            previewAlt={`Ảnh xem trước: ${selectedFile?.name ?? 'lá cây'}`}
          />
        </div>
      </div>
      <Dialog open={showSupported} onOpenChange={setShowSupported}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cây trồng đang được hỗ trợ</DialogTitle>
            <DialogDescription>
              {DIAGNOSIS_SCOPE_NOTICE} Các cây khác vẫn có trong cẩm nang để tra cứu.
            </DialogDescription>
          </DialogHeader>
          {supportedPlants.length > 0 ? (
            <ul className="grid max-h-80 gap-3 overflow-y-auto sm:grid-cols-2">
              {supportedPlants.map((plant) => (
                <li
                  key={plant.backendId ?? plant.id}
                  className="rounded-xl border border-border p-3 text-sm"
                >
                  {plant.name}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm leading-6 text-muted-foreground">
              Chưa tải được danh sách cây đang hoạt động. Vui lòng thử lại sau.
            </p>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};
