import type { RecommendedMedicine } from '@/types';

function isHttpUrl(value: string): boolean {
  try {
    const { protocol } = new URL(value);
    return protocol === 'https:' || protocol === 'http:';
  } catch {
    return false;
  }
}

export function RecommendedMedicines({ medicines }: { medicines: RecommendedMedicine[] }) {
  if (medicines.length === 0) return null;
  return (
    <details data-result-enter className="rounded-xl border border-border bg-surface p-4">
      <summary className="cursor-pointer font-semibold text-foreground">
        Thuốc bảo vệ thực vật tham khảo
      </summary>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">
        Đọc kỹ nhãn sản phẩm và tuân thủ liều lượng, số lần phun và thời gian cách ly ghi trên nhãn.
      </p>
      <ul aria-label="Thuốc bảo vệ thực vật tham khảo" className="mt-3 flex flex-col gap-3">
        {medicines.map((medicine) => (
          <li
            key={`${medicine.medicineId}-${medicine.plantDiseaseId}`}
            className="rounded-card border border-border p-4"
          >
            <h5 className="font-semibold">{medicine.productName}</h5>
            <dl className="mt-2 flex flex-col gap-2 text-sm leading-6">
              <div>
                <dt className="font-medium">Hoạt chất</dt>
                <dd className="text-muted-foreground">{medicine.activeIngredient}</dd>
              </div>
              <div>
                <dt className="font-medium">Công dụng</dt>
                <dd className="text-muted-foreground">{medicine.targetUse}</dd>
              </div>
              <div>
                <dt className="font-medium">Hướng dẫn theo nhãn</dt>
                <dd className="whitespace-pre-line text-muted-foreground">
                  {medicine.labelDirections}
                </dd>
              </div>
              <div>
                <dt className="font-medium">Cảnh báo an toàn</dt>
                <dd className="whitespace-pre-line text-muted-foreground">
                  {medicine.safetyWarning}
                </dd>
              </div>
              <div>
                <dt className="font-medium">Căn cứ đăng ký</dt>
                <dd className="whitespace-pre-line text-muted-foreground">
                  {medicine.labelReference}
                </dd>
              </div>
            </dl>
            {isHttpUrl(medicine.sourceUrl) && (
              <a
                href={medicine.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 inline-block text-sm font-medium text-primary underline underline-offset-4"
              >
                Xem nguồn của {medicine.productName}
              </a>
            )}
          </li>
        ))}
      </ul>
    </details>
  );
}
