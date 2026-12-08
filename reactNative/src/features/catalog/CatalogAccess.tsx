import { router } from 'expo-router';
import type { ReactNode } from 'react';

import { StatePanel } from '@/components/ui/StatePanel';
import type { AllowedReturnTarget } from '@/features/auth/returnTarget';
import { StartupFrame, StartupStatus } from '@/features/auth/screens/StartupStatus';
import { useStartupSession } from '@/features/auth/StartupSession';
import { SupportScreen } from '@/features/support/SupportScreen';

export function CatalogAccess({ children, returnTo }: { children: ReactNode; returnTo: AllowedReturnTarget }) {
  const { session, canRetry, retry } = useStartupSession();

  if (session.status === 'user') return children;
  if (session.status === 'guest') {
    return (
      <SupportScreen title="Tra cứu" onBack={() => router.canGoBack() ? router.back() : router.replace('/')}>
        <StatePanel
          kind="empty"
          title="Đăng nhập để tra cứu"
          message="Đăng nhập để xem danh mục cây trồng, bệnh, thuốc tham khảo và tài liệu."
          actionLabel="Đăng nhập"
          onAction={() => router.push({ pathname: '/login', params: { returnTo } })}
        />
      </SupportScreen>
    );
  }

  return (
    <StartupFrame>
      <StartupStatus kind={session.status === 'retry' ? session.reason : session.status} onRetry={canRetry ? retry : undefined} />
    </StartupFrame>
  );
}
