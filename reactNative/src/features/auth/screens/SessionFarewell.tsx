import { useEffect } from 'react';
import { Modal } from 'react-native';

import { useStartupSession } from '@/features/auth/StartupSession';
import { SessionConfirmation } from '@/features/auth/screens/StartupStatus';
import { theme } from '@/theme/tokens';

export function SessionFarewell() {
  const { farewell, dismissFarewell, session } = useStartupSession();

  useEffect(() => {
    if (!farewell) return;
    const timer = setTimeout(dismissFarewell, theme.startup.confirmationDuration);
    return () => clearTimeout(timer);
  }, [farewell, dismissFarewell]);

  if (!farewell || session.status !== 'guest') return null;

  return (
    <Modal presentationStyle="fullScreen" onRequestClose={() => {}}>
      <SessionConfirmation
        title={`Tạm biệt ${farewell.fullName}`}
        message={farewell.serverConfirmed
          ? 'Bạn đã đăng xuất.'
          : 'Đã đăng xuất trên thiết bị. Chưa xác nhận thu hồi phiên trên máy chủ.'}
      />
    </Modal>
  );
}
