import { redirect } from 'next/navigation';
import { getDetailPath } from '@/lib/appRoutes';

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ diseaseId?: string | string[]; search?: string | string[] }>;
}) {
  const { diseaseId, search } = await searchParams;
  if (typeof diseaseId === 'string' && /^[a-z0-9][a-z0-9-]*$/i.test(diseaseId)) {
    redirect(getDetailPath('diseases', diseaseId));
  }
  redirect(
    typeof search === 'string' && search
      ? `/diseases?${new URLSearchParams({ search })}`
      : '/diseases',
  );
}
