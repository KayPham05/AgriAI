import { useEffect, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { ReferenceImage } from '@/components/common/ReferenceImage';
import { MedicineReferencePhoto } from '@/components/common/MedicineReferencePhoto';
import { Button } from '@/components/ui/button';
import { LEAF_PHOTO_NOTE } from '@/data/leafPhotos';
import { catalogImageCandidates } from '@/lib/catalogImages';
import {
  readCatalogPage,
  recordName,
  type CatalogRecord,
  type PlantDiseasePair,
} from '@/services/knowledgeApi';
import { ArticleParagraphs, ArticleSections } from './KnowledgeArticleContent';
import { diseaseIllustration } from './PublicCatalogCard';
import { safeSource } from './catalogUi';

export function DiseaseArticleContent({
  disease,
  pairs,
}: {
  disease: CatalogRecord;
  pairs: PlantDiseasePair[];
}) {
  const illustration = diseaseIllustration(disease, pairs);
  const [image, fallbackImage] = catalogImageCandidates(disease.imageUrl, illustration?.src);
  const usesReferencePhoto = illustration?.src === image;
  const topics = [
    { title: 'Tổng quan', text: disease.description },
    { title: 'Triệu chứng', text: disease.symptoms },
    { title: 'Phòng ngừa', text: disease.prevention },
    { title: 'Xử lý', text: disease.treatment },
  ].flatMap(({ title, text }) => {
    const paragraphs = text?.trim().split(/\r?\n(?:[\t ]*\r?\n)+/);
    return paragraphs?.[0]
      ? [{ title, content: <ArticleParagraphs paragraphs={paragraphs} /> }]
      : [];
  });
  if (disease.conditionType !== 'Healthy') {
    topics.push({
      title: 'Thuốc bảo vệ thực vật tham khảo',
      content: <DiseaseMedicines diseaseId={disease.id} pairs={pairs} />,
    });
  }
  return (
    <ArticleSections
      sections={topics}
      source={safeSource(disease.sourceUrl)}
      media={
        <figure className="overflow-hidden rounded-media border border-border bg-surface">
          <ReferenceImage
            src={image}
            fallbackSrc={fallbackImage}
            alt={
              usesReferencePhoto && illustration
                ? illustration.alt
                : `Ảnh đối chiếu · ${recordName(disease)}`
            }
            className="max-h-72 object-contain"
            zoomable
          />
          {usesReferencePhoto && illustration && (
            <figcaption className="border-t border-border px-5 py-3 text-sm text-muted-foreground">
              {LEAF_PHOTO_NOTE}
            </figcaption>
          )}
        </figure>
      }
    />
  );
}

async function readDiseaseMedicines(diseaseId: string, signal: AbortSignal) {
  const records = new Map<string, CatalogRecord>();
  let pageNumber = 1;
  let hasNextPage: boolean;
  do {
    const page = await readCatalogPage('medicines', { diseaseId, pageNumber }, undefined, signal);
    for (const item of page.items) records.set(item.id, item);
    hasNextPage = page.hasNextPage;
    pageNumber++;
  } while (hasNextPage);
  return [...records.values()];
}

function DiseaseMedicines({ diseaseId, pairs }: { diseaseId: string; pairs: PlantDiseasePair[] }) {
  const [result, setResult] = useState<CatalogRecord[] | 'error' | null>(null);
  const [attempt, setAttempt] = useState(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: attempt is the user's explicit retry.
  useEffect(() => {
    const controller = new AbortController();
    readDiseaseMedicines(diseaseId, controller.signal)
      .then((records) => {
        if (!controller.signal.aborted) setResult(records);
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult('error');
      });
    return () => controller.abort();
  }, [diseaseId, attempt]);

  if (result === null) return <p role="status">Đang tải thuốc tham khảo…</p>;
  if (result === 'error')
    return (
      <div className="space-y-2">
        <p role="alert">Không tải được thuốc tham khảo.</p>
        <Button
          variant="outline"
          onClick={() => {
            setResult(null);
            setAttempt((value) => value + 1);
          }}
        >
          Thử lại
        </Button>
      </div>
    );

  const pairNames = new Map(
    pairs
      .filter(
        (pair) => pair.isActive && pair.plantIsActive !== false && pair.diseaseIsActive !== false,
      )
      .map((pair) => [pair.id, pair.plantName]),
  );
  const medicines = result.flatMap((record) => {
    const uses = record.uses?.filter((use) => pairNames.has(use.plantDiseaseId)) ?? [];
    return record.isActive && record.isPublic && uses.length > 0 ? [{ record, uses }] : [];
  });
  if (!medicines.length) return <p>Chưa có thuốc tham khảo được công khai cho bệnh này.</p>;

  return (
    <>
      <p className="text-sm">Đối chiếu đối tượng sử dụng và hướng dẫn trên nhãn sản phẩm.</p>
      <ul aria-label="Thuốc tương ứng" className="space-y-3">
        {medicines.map(({ record, uses }) => {
          const source = safeSource(record.sourceUrl);
          return (
            <li key={record.id}>
              <details className="group/medicine rounded-card border border-border">
                <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-card px-4 py-3 text-foreground [&::-webkit-details-marker]:hidden">
                  <span className="min-w-0 break-words">
                    <span className="block font-semibold">{recordName(record)}</span>
                    {record.activeIngredient && (
                      <span className="block text-sm text-muted-foreground">
                        {record.activeIngredient}
                      </span>
                    )}
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5 text-sm font-medium text-primary">
                    <span className="group-open/medicine:hidden">Xem chi tiết</span>
                    <span className="hidden group-open/medicine:inline">Thu gọn</span>
                    <ChevronDown
                      className="size-4 shrink-0 motion-safe:transition-transform group-open/medicine:rotate-180"
                      aria-hidden="true"
                    />
                  </span>
                </summary>
                <div className="grid items-start gap-4 border-t border-border p-4 text-sm md:grid-cols-[minmax(0,12rem)_minmax(0,1fr)]">
                  <MedicineReferencePhoto
                    name={recordName(record)}
                    imageUrl={record.imageUrl}
                    imageSourceUrl={record.imageSourceUrl}
                  />
                  <div className="min-w-0 space-y-3">
                    <dl className="space-y-3">
                      {[
                        { label: 'Công dụng', text: record.targetUse },
                        { label: 'Cảnh báo an toàn', text: record.safetyWarning },
                        { label: 'Tham chiếu nhãn', text: record.labelReference },
                      ].map(({ label, text }) =>
                        text ? (
                          <div key={label}>
                            <dt className="font-semibold text-foreground">{label}</dt>
                            <dd className="whitespace-pre-wrap [overflow-wrap:anywhere]">{text}</dd>
                          </div>
                        ) : null,
                      )}
                      {uses.map((use) => (
                        <div key={use.plantDiseaseId}>
                          <dt className="font-semibold text-foreground">
                            Hướng dẫn theo nhãn · {pairNames.get(use.plantDiseaseId)}
                          </dt>
                          <dd className="whitespace-pre-wrap [overflow-wrap:anywhere]">
                            {use.labelDirections}
                          </dd>
                        </div>
                      ))}
                    </dl>
                    {source && (
                      <a
                        href={source}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4"
                      >
                        Xem nguồn nhãn sản phẩm
                      </a>
                    )}
                  </div>
                </div>
              </details>
            </li>
          );
        })}
      </ul>
    </>
  );
}
