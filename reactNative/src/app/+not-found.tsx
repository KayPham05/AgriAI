import { router, useCanGoBack } from 'expo-router';

import { NotFoundScreen } from '@/features/support/NotFoundScreen';

export default function NotFoundRoute() {
  const canGoBack = useCanGoBack();

  return (
    <NotFoundScreen
      onHome={() => router.replace('/')}
      secondaryLabel={canGoBack ? 'Quay lại' : 'Mở Tra cứu'}
      onSecondary={() => {
        if (router.canGoBack()) {
          router.back();
          return;
        }

        router.replace('/(tabs)/catalog');
      }}
    />
  );
}
