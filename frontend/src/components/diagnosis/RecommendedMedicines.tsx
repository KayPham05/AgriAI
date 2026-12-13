import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import type { RecommendedMedicine } from '@/types';

export function RecommendedMedicines({
  medicines,
  onNavigate,
}: {
  medicines: RecommendedMedicine[];
  onNavigate?: () => void;
}) {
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
                <dd className="line-clamp-2 text-muted-foreground">{medicine.targetUse}</dd>
              </div>
            </dl>
            <Link
              href={`/medicines/${encodeURIComponent(medicine.medicineId)}`}
              onNavigate={onNavigate}
              aria-label={`Xem chi tiết ${medicine.productName}`}
              className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-full bg-secondary px-3 text-sm font-semibold text-primary transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              Xem chi tiết
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </details>
  );
}
