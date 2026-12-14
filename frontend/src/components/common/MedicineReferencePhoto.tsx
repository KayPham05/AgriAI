import { useState } from 'react';
import { catalogImageSource, safeHttpsUrl } from '@/lib/catalogImages';
import { ReferenceImage } from './ReferenceImage';

export function MedicineReferencePhoto({
  name,
  imageUrl,
  imageSourceUrl,
  compact = false,
}: {
  name: string;
  imageUrl?: string | null;
  imageSourceUrl?: string | null;
  compact?: boolean;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const image = catalogImageSource(imageUrl);
  const source = image && failedUrl !== image ? safeHttpsUrl(imageSourceUrl) : undefined;

  return (
    <figure className="overflow-hidden rounded-card border border-border bg-surface">
      <ReferenceImage
        src={image}
        alt={`Ảnh bao bì ${name}`}
        emptyLabel="Chưa có ảnh bao bì"
        zoomable={!compact}
        onError={() => setFailedUrl(image ?? null)}
        className={
          compact
            ? 'aspect-square max-h-28 gap-1 bg-surface-muted object-contain p-1'
            : 'aspect-square max-h-64 bg-surface-muted object-contain'
        }
      />
      {source && (
        <figcaption className="border-t border-border px-3 py-2 text-xs text-muted-foreground">
          {!compact && 'Ảnh bao bì tham khảo · '}
          <a
            href={source}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-primary underline underline-offset-2"
          >
            Nguồn ảnh
          </a>
        </figcaption>
      )}
    </figure>
  );
}
