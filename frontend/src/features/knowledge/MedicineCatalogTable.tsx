import Link from 'next/link';
import { MedicineReferencePhoto } from '@/components/common/MedicineReferencePhoto';
import { Button } from '@/components/ui/button';
import { recordName, type CatalogRecord } from '@/services/knowledgeApi';
import { publicPath } from './catalogUi';

export function MedicineCatalogTable({ medicines }: { medicines: CatalogRecord[] }) {
  return (
    <div className="overflow-hidden rounded-card border border-border bg-surface">
      <table className="w-full table-fixed border-collapse text-left">
        <caption className="sr-only">Danh sách thuốc</caption>
        <thead className="bg-surface-muted text-sm">
          <tr>
            <th scope="col" className="w-28 px-3 py-3 sm:w-40 sm:px-5">
              Ảnh bao bì
            </th>
            <th scope="col" className="px-3 py-3 sm:px-5">
              Thông tin thuốc
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border border-t border-border">
          {medicines.map((medicine) => {
            const name = recordName(medicine);
            const href = `${publicPath('medicines')}/${medicine.id}`;

            return (
              <tr key={medicine.id}>
                <td className="px-3 py-3 align-top sm:px-5">
                  <MedicineReferencePhoto
                    name={name}
                    imageUrl={medicine.imageUrl}
                    imageSourceUrl={medicine.imageSourceUrl}
                    compact
                  />
                </td>
                <td className="px-3 py-3 align-top wrap-anywhere sm:px-5">
                  <h2 className="text-base font-semibold sm:text-lg">
                    <Link
                      href={href}
                      className="rounded-sm hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring"
                    >
                      {name}
                    </Link>
                  </h2>
                  {medicine.activeIngredient && (
                    <p className="mt-1 text-sm text-muted-foreground">
                      {medicine.activeIngredient}
                    </p>
                  )}
                  <p className="mt-2 line-clamp-3 text-sm leading-6 text-muted-foreground">
                    {medicine.targetUse ||
                      medicine.description ||
                      'Xem đối tượng sử dụng và hướng dẫn đã được công khai.'}
                  </p>
                  <Button asChild variant="link" className="min-h-11 px-0">
                    <Link href={href}>Xem chi tiết</Link>
                  </Button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
