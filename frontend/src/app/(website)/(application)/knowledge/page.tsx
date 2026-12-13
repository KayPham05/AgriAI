import type { Metadata } from 'next';
import { CatalogRoute } from '@/features/knowledge/CatalogRoute';
export const metadata: Metadata = { title: 'Trích xuất nông nghiệp | Tomari' };
export default function Page() {
  return <CatalogRoute kind="knowledge-documents" />;
}
