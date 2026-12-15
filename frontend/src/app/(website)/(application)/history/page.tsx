import type { Metadata } from 'next';
import { HistoryRoute } from '@/features/history/HistoryRoute';
export const metadata: Metadata = { title: 'Lịch sử chẩn đoán | Tomari' };
export default function Page() {
  return <HistoryRoute />;
}
