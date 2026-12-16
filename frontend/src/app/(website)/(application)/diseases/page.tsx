import type { Metadata } from 'next';
import { CatalogRoute } from '@/features/knowledge/CatalogRoute';
export const metadata: Metadata = { title: 'Bệnh thường gặp | Tomari' };
export default function Page() {
  return <CatalogRoute kind="diseases" />;
}
