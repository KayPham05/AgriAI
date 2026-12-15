import { Suspense } from 'react';
import { PublicCatalog } from './PublicCatalog';
import type { PublicCatalogKind } from './catalogUi';
export function CatalogRoute({ kind, id }: { kind: PublicCatalogKind; id?: string }) {
  return (
    <Suspense
      fallback={
        <p role="status" className="p-6">
          Đang tải danh mục...
        </p>
      }
    >
      <PublicCatalog kind={kind} id={id} />
    </Suspense>
  );
}
