import { useLocalSearchParams } from 'expo-router';

import { NotificationsFeature } from '@/features/notifications/NotificationsFeature';

export default function NotificationsRoute() {
  const { openId } = useLocalSearchParams<{ openId?: string | string[] }>();
  return <NotificationsFeature initialOpenId={typeof openId === 'string' ? openId : undefined} />;
}
