import { useState } from 'react';
import Image from 'next/image';
import { ImageOff } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ReferenceImageProps {
  src?: string;
  fallbackSrc?: string;
  alt: string;
  className?: string;
}

/** Never substitute a healthy crop photograph for a missing disease reference. */
export function ReferenceImage({ src, fallbackSrc, alt, className }: ReferenceImageProps) {
  const [failedSources, setFailedSources] = useState<string[]>([]);
  const image = [src, fallbackSrc].find((source) => source && !failedSources.includes(source));

  if (!image) {
    return (
      <span
        className={cn(
          'flex aspect-[4/3] w-full flex-col items-center justify-center gap-3 bg-surface-muted p-6 text-center whitespace-normal',
          className,
        )}
      >
        <ImageOff className="size-6 text-primary" aria-hidden="true" />
        <span className="text-sm font-medium text-muted-foreground">Chưa có ảnh đối chiếu</span>
      </span>
    );
  }

  return (
    <Image
      unoptimized
      key={image}
      src={image}
      alt={alt}
      width={640}
      height={480}
      loading="lazy"
      onError={() => setFailedSources((failed) => [...failed, image])}
      className={cn('aspect-[4/3] w-full object-cover', className)}
    />
  );
}
