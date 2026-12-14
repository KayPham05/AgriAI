import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Modal, PanResponder, Pressable, StyleSheet, View } from 'react-native';

import { ActionButton } from '@/components/ui/ActionButton';
import { Badge, BadgeText } from '@/components/ui/badge';
import { Box } from '@/components/ui/box';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Heading } from '@/components/ui/heading';
import { HStack } from '@/components/ui/hstack';
import { SafeAreaView } from '@/components/ui/safe-area-view';
import { ScrollView } from '@/components/ui/scroll-view';
import { StatePanel } from '@/components/ui/StatePanel';
import { Text } from '@/components/ui/text';
import { VStack } from '@/components/ui/vstack';
import { theme } from '@/theme/tokens';
import type { NotificationItem, NotificationResult } from './notificationApi';

export type InboxState = NotificationResult | { kind: 'loading' };

type Props = {
  state: InboxState;
  busy?: boolean;
  mutationError?: boolean;
  notice?: string;
  initialOpenId?: string;
  onBack?: () => void;
  onRetry: () => void;
  onPage: (page: number) => void;
  onUpdateAll: (dismiss: boolean) => void;
  onMarkRead?: (id: string) => void;
  onUpdateSelected?: (ids: string[], dismiss: boolean) => void;
};

function formatKindLabel(kind: string): string {
  const normalized = kind.trim().toLowerCase();
  if (normalized === 'warning' || normalized.includes('expir')) return 'Cảnh báo';
  if (normalized.includes('account')) return 'Tài khoản';
  if (normalized === 'system') return 'Hệ thống';
  return 'Thông báo';
}

function isWarningKind(kind: string): boolean {
  const normalized = kind.trim().toLowerCase();
  return normalized === 'warning' || normalized.includes('expir');
}

interface SwipeableInboxRowProps {
  item: NotificationItem;
  selectionMode: boolean;
  selected: boolean;
  onPress: () => void;
  onSwipeMarkRead?: () => void;
}

function SwipeableInboxRow({
  item,
  selectionMode,
  selected,
  onPress,
  onSwipeMarkRead,
}: SwipeableInboxRowProps) {
  const isUnread = !item.readAt;
  const isWarning = isWarningKind(item.kind);
  const [translateX] = useState(() => new Animated.Value(0));

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_evt, gesture) =>
          !selectionMode &&
          isUnread &&
          Boolean(onSwipeMarkRead) &&
          Math.abs(gesture.dx) > 16 &&
          Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.4,
        onPanResponderMove: (_evt, gesture) => {
          const clamped = Math.max(-96, Math.min(96, gesture.dx));
          translateX.setValue(clamped);
        },
        onPanResponderRelease: (_evt, gesture) => {
          const triggered =
            Math.abs(gesture.dx) >= 52 || (Math.abs(gesture.vx) > 0.35 && Math.abs(gesture.dx) >= 24);
          if (triggered && isUnread && onSwipeMarkRead) {
            onSwipeMarkRead();
          }
          Animated.spring(translateX, {
            toValue: 0,
            tension: 200,
            friction: 18,
            useNativeDriver: true,
          }).start();
        },
        onPanResponderTerminate: () => {
          Animated.spring(translateX, {
            toValue: 0,
            tension: 200,
            friction: 18,
            useNativeDriver: true,
          }).start();
        },
      }),
    [selectionMode, isUnread, onSwipeMarkRead, translateX],
  );

  return (
    <Box className="relative overflow-hidden rounded-2xl">
      {!selectionMode && isUnread && (
        <Box className="absolute inset-0 bg-secondary flex-row items-center justify-between px-4 rounded-2xl">
          <Text size="xs" bold className="text-primary">
            ✓ Đã đọc
          </Text>
          <Text size="xs" bold className="text-primary">
            ✓ Đã đọc
          </Text>
        </Box>
      )}
      <Animated.View style={{ transform: [{ translateX }] }} {...panResponder.panHandlers}>
        <Pressable
          accessibilityRole={selectionMode ? 'checkbox' : 'button'}
          accessibilityState={selectionMode ? { checked: selected } : undefined}
          accessibilityLabel={`${formatKindLabel(item.kind)}: ${item.message}`}
          onPress={onPress}
          className={`flex-row items-center gap-3 rounded-2xl border p-3.5 ${
            selected
              ? 'border-primary bg-secondary/50'
              : isUnread
                ? 'border-accent bg-card active:bg-muted'
                : 'border-border bg-card/80 active:bg-muted'
          }`}
        >
          {selectionMode ? (
            <Box
              className={`w-6 h-6 rounded-full border-2 items-center justify-center ${
                selected ? 'bg-primary border-primary' : 'bg-card border-border'
              }`}
            >
              {selected && (
                <Text accessible={false} size="2xs" bold className="text-primary-foreground">
                  ✓
                </Text>
              )}
            </Box>
          ) : (
            <Box
              className={`w-10 h-10 rounded-xl items-center justify-center ${
                isWarning && isUnread ? 'bg-warning-muted' : 'bg-muted'
              }`}
            >
              <Text
                size="sm"
                bold
                className={
                  isWarning && isUnread
                    ? 'text-warning'
                    : isUnread
                      ? 'text-primary'
                      : 'text-muted-foreground'
                }
              >
                {isWarning ? '!' : isUnread ? 'AI' : '✓'}
              </Text>
            </Box>
          )}

          <VStack space="xs" className="flex-1">
            <HStack className="items-center justify-between gap-2">
              <Badge action={isWarning && isUnread ? 'warning' : isUnread ? 'success' : 'muted'} size="sm">
                <BadgeText>{isUnread ? 'Chưa đọc' : 'Đã đọc'}</BadgeText>
              </Badge>
              <Text size="2xs" className="text-muted-foreground">
                {new Date(item.createdAt).toLocaleString('vi-VN')}
              </Text>
            </HStack>
            <Text selectable={!selectionMode} size="sm" bold={isUnread} className="text-foreground">
              {item.message}
            </Text>
          </VStack>
        </Pressable>
      </Animated.View>
    </Box>
  );
}

/** S24 Notifications inbox supporting detail modal, swipe-to-read, and Photos-style multi-select. */
export function NotificationsScreen({
  state,
  busy = false,
  mutationError,
  notice,
  initialOpenId,
  onBack,
  onRetry,
  onPage,
  onUpdateAll,
  onMarkRead,
  onUpdateSelected,
}: Props) {
  const [confirmMode, setConfirmMode] = useState<'all' | 'selected' | null>(null);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [dismissedInitial, setDismissedInitial] = useState(false);
  const markedInitialRef = useRef<string | null>(null);

  const page = state.kind === 'loaded' ? state : null;
  const pageItems = page?.items ?? [];
  const allSelected = pageItems.length > 0 && selectedIds.length === pageItems.length;

  const activeDetailId = detailId ?? (!dismissedInitial ? initialOpenId ?? null : null);
  const activeDetailItem = activeDetailId
    ? pageItems.find((item) => item.id === activeDetailId) ?? null
    : null;

  useEffect(() => {
    if (!activeDetailItem || activeDetailItem.readAt || !onMarkRead) return;
    if (markedInitialRef.current === activeDetailItem.id) return;
    markedInitialRef.current = activeDetailItem.id;
    onMarkRead(activeDetailItem.id);
  }, [activeDetailItem, onMarkRead]);

  function toggleSelection(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((entry) => entry !== id) : [...prev, id],
    );
  }

  function handleToggleSelectAll() {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(pageItems.map((item) => item.id));
    }
  }

  function handleExitSelection() {
    setSelectionMode(false);
    setSelectedIds([]);
  }

  function handleOpenDetail(item: NotificationItem) {
    setDismissedInitial(false);
    setDetailId(item.id);
    if (!item.readAt) {
      markedInitialRef.current = item.id;
      onMarkRead?.(item.id);
    }
  }

  function handleCloseDetail() {
    setDetailId(null);
    setDismissedInitial(true);
  }

  const selectedUnreadCount = pageItems.filter(
    (item) => selectedIds.includes(item.id) && !item.readAt,
  ).length;

  return (
    <SafeAreaView testID="notifications-screen" edges={['top', 'bottom']}>
      <Box className="px-5 pt-2 pb-2 border-b border-border bg-background">
        {selectionMode ? (
          <HStack className="items-center justify-between min-h-12">
            <Pressable
              testID="notifications-cancel-select-button"
              accessibilityRole="button"
              accessibilityLabel="Hủy chọn"
              onPress={handleExitSelection}
              className="py-2 px-3 rounded-full active:bg-muted"
            >
              <Text size="sm" bold className="text-muted-foreground">
                Hủy
              </Text>
            </Pressable>
            <Text size="md" bold className="text-foreground">
              {`Đã chọn ${selectedIds.length}`}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={allSelected ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}
              onPress={handleToggleSelectAll}
              className="py-2 px-3 rounded-full bg-secondary active:bg-muted"
            >
              <Text size="xs" bold className="text-primary">
                {allSelected ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}
              </Text>
            </Pressable>
          </HStack>
        ) : (
          <HStack space="sm" className="items-center justify-between min-h-12">
            <HStack space="sm" className="items-center flex-1">
              {onBack && (
                <Pressable
                  testID="notifications-back-button"
                  accessibilityRole="button"
                  accessibilityLabel="Quay lại"
                  onPress={onBack}
                  className="w-10 h-10 rounded-full bg-card border border-border items-center justify-center active:bg-muted"
                >
                  <Text size="lg" bold className="text-foreground">
                    {'‹'}
                  </Text>
                </Pressable>
              )}
              <VStack className="flex-1">
                <Text size="xs" bold className="text-primary">
                  Sổ tay vườn nhà
                </Text>
                <Heading size="xl" bold className="text-foreground">
                  Thông báo
                </Heading>
              </VStack>
            </HStack>
            {page && page.items.length > 0 && (
              <Pressable
                testID="notifications-select-button"
                accessibilityRole="button"
                accessibilityLabel="Chọn"
                disabled={busy}
                onPress={() => {
                  setSelectionMode(true);
                  setSelectedIds([]);
                }}
                className="py-2 px-3.5 rounded-full bg-card border border-border active:bg-muted"
              >
                <Text size="xs" bold className="text-primary">
                  Chọn
                </Text>
              </Pressable>
            )}
          </HStack>
        )}
      </Box>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ flexGrow: 1 }}
        showsVerticalScrollIndicator={false}
      >
        <Box className="w-full max-w-[640px] self-center px-5 pt-3 pb-24">
          <VStack space="md">
            <Text size="sm" className="text-muted-foreground">
              Thông tin được gửi đến tài khoản của bạn.
            </Text>

            {notice ? (
              <Text accessibilityLiveRegion="polite" size="sm" className="text-primary">
                {notice}
              </Text>
            ) : null}

            {mutationError && (
              <Text accessibilityRole="alert" size="sm" className="text-destructive">
                Không thể cập nhật thông báo. Vui lòng thử lại.
              </Text>
            )}

            {state.kind === 'loading' && (
              <StatePanel kind="loading" title="Đang tải thông báo" message="Vui lòng chờ…" />
            )}

            {state.kind !== 'loading' && state.kind !== 'loaded' && (
              <StatePanel
                kind="error"
                title="Không thể tải thông báo"
                message="Kiểm tra kết nối và thử lại."
                actionLabel="Thử lại"
                onAction={onRetry}
              />
            )}

            {page && page.items.length === 0 && (
              <StatePanel
                kind="empty"
                title="Chưa có thông báo"
                message="Bạn chưa có thông báo nào."
              />
            )}

            {page && page.items.length > 0 && (
              <>
                {!selectionMode && (
                  <ActionButton
                    testID="notifications-mark-all-read-button"
                    label="Đánh dấu tất cả đã đọc"
                    variant="secondary"
                    onPress={() => onUpdateAll(false)}
                    disabled={busy}
                  />
                )}

                <VStack space="sm">
                  {page.items.map((item) => (
                    <SwipeableInboxRow
                      key={item.id}
                      item={item}
                      selectionMode={selectionMode}
                      selected={selectedIds.includes(item.id)}
                      onPress={() =>
                        selectionMode ? toggleSelection(item.id) : handleOpenDetail(item)
                      }
                      onSwipeMarkRead={onMarkRead ? () => onMarkRead(item.id) : undefined}
                    />
                  ))}
                </VStack>

                <VStack space="sm" className="pt-2">
                  <Text
                    accessibilityLiveRegion="polite"
                    size="xs"
                    className="text-muted-foreground text-center"
                  >
                    Trang {page.pageNumber}/{Math.max(1, page.totalPages)}
                  </Text>
                  <HStack space="sm">
                    <Box className="flex-1">
                      <ActionButton
                        label="Trang trước"
                        variant="ghost"
                        disabled={busy || page.pageNumber <= 1}
                        onPress={() => onPage(page.pageNumber - 1)}
                      />
                    </Box>
                    <Box className="flex-1">
                      <ActionButton
                        label="Trang sau"
                        variant="ghost"
                        disabled={busy || page.pageNumber >= page.totalPages}
                        onPress={() => onPage(page.pageNumber + 1)}
                      />
                    </Box>
                  </HStack>
                  {!selectionMode && (
                    <ActionButton
                      label="Xóa tất cả thông báo"
                      variant="ghost"
                      disabled={busy}
                      onPress={() => setConfirmMode('all')}
                    />
                  )}
                </VStack>
              </>
            )}
          </VStack>
        </Box>
      </ScrollView>

      {selectionMode && (
        <Box className="px-5 py-3 border-t border-border bg-card">
          <HStack space="sm" className="w-full max-w-[640px] self-center">
            <Box className="flex-1">
              <ActionButton
                label="Đánh dấu đã đọc"
                variant="secondary"
                disabled={busy || selectedUnreadCount === 0}
                onPress={() => {
                  onUpdateSelected?.(selectedIds, false);
                  handleExitSelection();
                }}
              />
            </Box>
            <Box className="flex-1">
              <ActionButton
                label={`Xóa (${selectedIds.length})`}
                variant="destructive"
                disabled={busy || selectedIds.length === 0}
                onPress={() => setConfirmMode('selected')}
              />
            </Box>
          </HStack>
        </Box>
      )}

      <Modal
        transparent
        visible={Boolean(activeDetailItem)}
        animationType="fade"
        onRequestClose={handleCloseDetail}
      >
        <View style={styles.detailBackdrop}>
          <Pressable style={styles.detailDismiss} onPress={handleCloseDetail} />
          {activeDetailItem && (
            <Card variant="outline" size="lg" className="w-full max-w-[420px] rounded-3xl">
              <VStack space="md">
                <HStack className="items-center justify-between">
                  <Badge
                    action={isWarningKind(activeDetailItem.kind) ? 'warning' : 'info'}
                    size="md"
                  >
                    <BadgeText>{formatKindLabel(activeDetailItem.kind)}</BadgeText>
                  </Badge>
                  <Text size="xs" className="text-muted-foreground">
                    {new Date(activeDetailItem.createdAt).toLocaleString('vi-VN')}
                  </Text>
                </HStack>
                <Heading size="lg" className="text-foreground">
                  Chi tiết thông báo
                </Heading>
                <Text selectable size="md" className="text-foreground">
                  {activeDetailItem.message}
                </Text>
                <ActionButton label="Đóng" onPress={handleCloseDetail} />
              </VStack>
            </Card>
          )}
        </View>
      </Modal>

      {confirmMode && (
        <ConfirmDialog
          visible
          title={
            confirmMode === 'selected'
              ? `Xóa ${selectedIds.length} thông báo đã chọn?`
              : 'Xóa tất cả thông báo?'
          }
          message="Thao tác này chỉ xóa thông báo của tài khoản, không xóa ảnh hay kết quả chẩn đoán."
          confirmLabel="Xác nhận xóa"
          destructive
          busy={busy}
          error={mutationError ? 'Chưa xóa được. Bạn có thể thử lại.' : undefined}
          onCancel={() => {
            if (!busy) setConfirmMode(null);
          }}
          onConfirm={() => {
            const mode = confirmMode;
            setConfirmMode(null);
            if (mode === 'selected') {
              onUpdateSelected?.(selectedIds, true);
              handleExitSelection();
            } else {
              onUpdateAll(true);
            }
          }}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  detailBackdrop: {
    flex: 1,
    backgroundColor: theme.colors.scrim,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  detailDismiss: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
});
