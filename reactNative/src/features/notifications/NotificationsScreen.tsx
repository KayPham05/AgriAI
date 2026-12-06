import { useState } from 'react';
import { Text, View } from 'react-native';
import { ActionButton } from '@/components/ui/ActionButton';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { StatePanel } from '@/components/ui/StatePanel';
import { SupportScreen, supportStyles as styles } from '@/features/support/SupportScreen';
import type { NotificationResult } from './notificationApi';

export type InboxState = NotificationResult | { kind: 'loading' };
type Props = { state: InboxState; busy?: boolean; mutationError?: boolean; notice?: string;
  onRetry: () => void; onPage: (page: number) => void; onUpdateAll: (dismiss: boolean) => void };

export function NotificationsScreen({ state, busy = false, mutationError, notice, onRetry, onPage, onUpdateAll }: Props) {
  const [confirm, setConfirm] = useState(false);
  const page = state.kind === 'loaded' ? state : null;
  return <SupportScreen title="Thông báo">
    <Text style={styles.body}>Thông tin được gửi đến tài khoản của bạn.</Text>
    {notice && <Text accessibilityLiveRegion="polite" style={styles.body}>{notice}</Text>}
    {mutationError && <Text accessibilityRole="alert" style={styles.error}>Không thể cập nhật thông báo. Vui lòng thử lại.</Text>}
    {state.kind === 'loading' && <StatePanel kind="loading" title="Đang tải thông báo" message="Vui lòng chờ…" />}
    {state.kind !== 'loading' && state.kind !== 'loaded' && <StatePanel kind="error" title="Không thể tải thông báo"
      message="Kiểm tra kết nối và thử lại." actionLabel="Thử lại" onAction={onRetry} />}
    {page && page.items.length === 0 && <StatePanel kind="empty" title="Chưa có thông báo" message="Bạn chưa có thông báo nào." />}
    {page && page.items.length > 0 && <>
      <ActionButton label="Đánh dấu tất cả đã đọc" variant="secondary" onPress={() => onUpdateAll(false)} disabled={busy} />
      <View>{page.items.map(item => <View key={item.id} style={styles.row}>
        <Text style={styles.heading}>{item.readAt ? 'Đã đọc' : 'Chưa đọc'}</Text>
        <Text selectable style={styles.body}>{item.message}</Text>
        <Text style={styles.caption}>{new Date(item.createdAt).toLocaleString('vi-VN')}</Text>
      </View>)}</View>
      <Text accessibilityLiveRegion="polite" style={styles.caption}>Trang {page.pageNumber}/{Math.max(1, page.totalPages)}</Text>
      <ActionButton label="Trang trước" variant="ghost" disabled={busy || page.pageNumber <= 1} onPress={() => onPage(page.pageNumber - 1)} />
      <ActionButton label="Trang sau" variant="ghost" disabled={busy || page.pageNumber >= page.totalPages} onPress={() => onPage(page.pageNumber + 1)} />
      <ActionButton label="Xóa tất cả thông báo" variant="ghost" disabled={busy} onPress={() => setConfirm(true)} />
    </>}
    {confirm && <ConfirmDialog visible title="Xóa tất cả thông báo?" message="Thao tác này chỉ xóa thông báo của tài khoản, không xóa ảnh hay kết quả chẩn đoán."
      confirmLabel="Xác nhận xóa" destructive busy={busy} error={mutationError ? 'Chưa xóa được. Bạn có thể thử lại.' : undefined}
      onCancel={() => { if (!busy) setConfirm(false); }} onConfirm={() => { setConfirm(false); onUpdateAll(true); }} />}
  </SupportScreen>;
}
