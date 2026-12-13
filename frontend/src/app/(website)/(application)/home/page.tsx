import type { Metadata } from 'next';
import { HomeRoute } from '@/features/home/HomeRoute';
export const metadata: Metadata = { title: 'Trang chủ | Tomari' };
export default function Page() {
  return <HomeRoute />;
}
