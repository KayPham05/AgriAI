import { useState } from 'react';
import Image from 'next/image';
import { ImageOff, Maximize2, ZoomIn, ZoomOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

interface ReferenceImageProps {
  src?: string;
  fallbackSrc?: string;
  alt: string;
  illustration?: { src: string; alt: string; caption: string };
  className?: string;
  emptyLabel?: string;
  zoomable?: boolean;
  onError?: () => void;
}

/** Never substitute a healthy crop photograph for a missing disease reference. */
export function ReferenceImage({
  src,
  fallbackSrc,
  alt,
  illustration,
  className,
  emptyLabel = 'Chưa có ảnh đối chiếu',
  zoomable = false,
  onError,
}: ReferenceImageProps) {
  const [failedSources, setFailedSources] = useState<string[]>([]);
  const [zoomed, setZoomed] = useState(false);
  const imageSource = [src, fallbackSrc].find(
    (source) => source && !failedSources.includes(source),
  );

  if (!imageSource) {
    return (
      <span
        className={cn(
          'flex aspect-[4/3] w-full flex-col items-center justify-center gap-3 bg-surface-muted p-6 text-center whitespace-normal',
          className,
        )}
      >
        <ImageOff className="size-6 text-primary" aria-hidden="true" />
        <span className="text-sm font-medium text-muted-foreground">{emptyLabel}</span>
      </span>
    );
  }

  const activeIllustration = illustration?.src === imageSource ? illustration : undefined;
  const imageAlt = activeIllustration?.alt ?? alt;
  const markImageFailed = () => {
    const nextFailed = [...failedSources, imageSource];
    setFailedSources(nextFailed);
    if (![src, fallbackSrc].some((source) => source && !nextFailed.includes(source))) {
      onError?.();
    }
  };

  const image = (
    <Image
      unoptimized
      key={imageSource}
      src={imageSource}
      alt={imageAlt}
      width={640}
      height={480}
      loading="lazy"
      onError={markImageFailed}
      className={cn('aspect-[4/3] w-full object-cover', className)}
    />
  );
  const preview = zoomable ? (
    <Dialog
      onOpenChange={(open) => {
        if (!open) setZoomed(false);
      }}
    >
      <DialogTrigger asChild>
        <button
          type="button"
          aria-label={`Xem ảnh lớn: ${imageAlt}`}
          className="relative block w-full cursor-zoom-in focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
        >
          {image}
          <span
            className="pointer-events-none absolute right-2 bottom-2 grid size-10 place-items-center rounded-full bg-surface text-primary shadow-sm"
            aria-hidden="true"
          >
            <Maximize2 className="size-4" />
          </span>
        </button>
      </DialogTrigger>
      <DialogContent
        className="flex max-h-[90dvh] flex-col overflow-hidden sm:max-w-4xl"
        data-tomari=""
      >
        <DialogHeader className="shrink-0">
          <DialogTitle>{imageAlt}</DialogTitle>
          <DialogDescription>
            {zoomed ? 'Cuộn trong khung để xem từng phần ảnh.' : 'Phóng to để xem chi tiết ảnh.'}
            {activeIllustration && ` ${activeIllustration.caption}`}
          </DialogDescription>
        </DialogHeader>
        <section
          tabIndex={zoomed ? 0 : undefined}
          aria-label="Khung xem ảnh"
          className="min-h-0 overflow-auto overscroll-contain rounded-card bg-surface-muted focus-visible:outline-2 focus-visible:outline-ring"
        >
          <Image
            unoptimized
            src={imageSource}
            alt={imageAlt}
            onError={markImageFailed}
            width={1200}
            height={900}
            className={
              zoomed ? 'h-auto w-[200%] max-w-none' : 'h-auto max-h-[65dvh] w-full object-contain'
            }
          />
        </section>
        <Button variant="outline" className="shrink-0 self-end" onClick={() => setZoomed(!zoomed)}>
          {zoomed ? <ZoomOut aria-hidden="true" /> : <ZoomIn aria-hidden="true" />}
          {zoomed ? 'Vừa khung' : 'Phóng to'}
        </Button>
      </DialogContent>
    </Dialog>
  ) : (
    image
  );

  return (
    <>
      {preview}
      {activeIllustration && (
        <figcaption className="border-t border-border px-5 py-3 text-sm text-muted-foreground">
          {activeIllustration.caption}
        </figcaption>
      )}
    </>
  );
}
