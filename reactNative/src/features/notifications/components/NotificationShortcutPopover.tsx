import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Image,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Badge, BadgeText } from '@/components/ui/badge';
import { Box } from '@/components/ui/box';
import { HStack } from '@/components/ui/hstack';
import { Text } from '@/components/ui/text';
import { VStack } from '@/components/ui/vstack';
import type { NotificationItem } from '@/features/notifications/notificationApi';
import { theme } from '@/theme/tokens';

export interface NotificationShortcutPopoverProps {
  visible: boolean;
  status: 'loading' | 'loaded' | 'error';
  items: readonly NotificationItem[];
  unreadCount: number;
  busy?: boolean;
  mutationError?: string | null;
  onClose: () => void;
  onOpenAll?: () => void;
  onRetry?: () => void;
  onSelectItem?: (item: NotificationItem) => void;
  onSwipeMarkRead?: (item: NotificationItem) => void;
  onMarkAllRead?: () => void;
}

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

function formatShortDate(raw: string): string {
  if (!raw) return 'Mới';
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  const day = String(parsed.getDate()).padStart(2, '0');
  const month = String(parsed.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}/${parsed.getFullYear()}`;
}

/** Swipeable shortcut row: tap to open in Notifications screen, swipe horizontally to mark read. */
function SwipeableShortcutRow({
  item,
  onSelect,
  onSwipeRead,
}: {
  item: NotificationItem;
  onSelect?: (item: NotificationItem) => void;
  onSwipeRead?: (item: NotificationItem) => void;
}) {
  const isUnread = !item.readAt;
  const isWarning = isWarningKind(item.kind);
  const timeLabel = isUnread
    ? formatShortDate(item.createdAt)
    : `${formatShortDate(item.createdAt)} · Đã đọc`;

  const [translateX] = useState(() => new Animated.Value(0));

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_evt, gesture) =>
          isUnread && Boolean(onSwipeRead) && Math.abs(gesture.dx) > 14 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.4,
        onPanResponderMove: (_evt, gesture) => {
          const clamped = Math.max(-90, Math.min(90, gesture.dx));
          translateX.setValue(clamped);
        },
        onPanResponderRelease: (_evt, gesture) => {
          const triggered = Math.abs(gesture.dx) >= 48 || (Math.abs(gesture.vx) > 0.35 && Math.abs(gesture.dx) >= 24);
          if (triggered && isUnread && onSwipeRead) {
            onSwipeRead(item);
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
    [isUnread, item, onSwipeRead, translateX],
  );

  return (
    <Box className="relative overflow-hidden rounded-[14px]">
      {isUnread && (
        <Box className="absolute inset-0 bg-secondary flex-row items-center justify-between px-3 rounded-[14px]">
          <Text size="2xs" bold className="text-primary">
            ✓ Đã đọc
          </Text>
          <Text size="2xs" bold className="text-primary">
            ✓ Đã đọc
          </Text>
        </Box>
      )}
      <Animated.View style={{ transform: [{ translateX }] }} {...panResponder.panHandlers}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${formatKindLabel(item.kind)}: ${item.message}`}
          onPress={() => onSelect?.(item)}
          className={`flex-row items-center gap-2.5 p-2.5 rounded-[14px] ${
            isUnread ? 'bg-muted active:bg-secondary' : 'bg-card active:bg-muted'
          }`}
        >
          <Box
            className={`w-9 h-9 rounded-[10px] items-center justify-center ${
              isWarning && isUnread ? 'bg-warning-muted' : 'bg-muted'
            }`}
          >
            <Text
              size="xs"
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
          <VStack space="xs" className="flex-1">
            <Text
              size="xs"
              bold={isUnread}
              numberOfLines={2}
              className={isUnread ? 'text-foreground' : 'text-muted-foreground'}
            >
              {item.message}
            </Text>
            <Text size="2xs" className="text-muted-foreground">
              {`${formatKindLabel(item.kind)} · ${timeLabel}`}
            </Text>
          </VStack>
          {isUnread && <Box className="w-2 h-2 rounded-full bg-primary" />}
        </Pressable>
      </Animated.View>
    </Box>
  );
}

/** Floating Zalo/Messenger-style notification shortcut popover anchored to the top-right bell. */
export function NotificationShortcutPopover({
  visible,
  status,
  items,
  unreadCount,
  busy = false,
  mutationError = null,
  onClose,
  onOpenAll,
  onRetry,
  onSelectItem,
  onSwipeMarkRead,
  onMarkAllRead,
}: NotificationShortcutPopoverProps) {
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const popoverWidth = Math.min(Math.max(windowWidth - 40, 260), 360);

  const [progress] = useState(() => new Animated.Value(0));
  const [opacity] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!visible) {
      progress.setValue(0);
      opacity.setValue(0);
      return;
    }

    progress.setValue(0);
    opacity.setValue(0);

    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 150,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.spring(progress, {
        toValue: 1,
        tension: 150,
        friction: 14,
        useNativeDriver: true,
      }),
    ]).start();
  }, [visible, progress, opacity]);

  const scale = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0.22, 1],
  });
  const translateX = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [popoverWidth * 0.38, 0],
  });
  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [-110, 0],
  });

  const unreadItems = items.filter((item) => !item.readAt);

  if (!visible) return null;

  return (
    <Modal
      transparent
      visible={visible}
      animationType="none"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <Box className="flex-1">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Đóng thông báo"
          onPress={onClose}
          style={styles.scrimPressable}
        >
          <Animated.View style={[styles.scrimFill, { opacity }]} />
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Thông báo"
          onPress={onClose}
          style={[
            styles.activeBellAnchor,
            { top: insets.top + 8, right: 20 },
          ]}
        >
          <Image
            source={require('../../../../assets/shell/bell.png')}
            accessible={false}
            style={{ width: 22, height: 22, tintColor: theme.colors.primary }}
            resizeMode="contain"
          />
          {unreadCount > 0 && (
            <Box className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-destructive border-2 border-background items-center justify-center">
              <Text size="2xs" bold className="text-primary-foreground">
                {unreadCount > 9 ? '9+' : String(unreadCount)}
              </Text>
            </Box>
          )}
        </Pressable>

        <Animated.View
          accessibilityViewIsModal
          style={[
            styles.popoverCard,
            {
              width: popoverWidth,
              top: insets.top + 64,
              right: 20,
              opacity,
              transform: [{ translateX }, { translateY }, { scale }],
            },
          ]}
        >
          <HStack space="sm" className="items-center justify-between">
            <HStack space="sm" className="items-center">
              <Text size="md" bold className="text-foreground">
                Thông báo
              </Text>
              {unreadCount > 0 && (
                <Badge action="warning" variant="solid" size="sm">
                  <BadgeText>{`${unreadCount} mới`}</BadgeText>
                </Badge>
              )}
            </HStack>
            {unreadCount > 0 && onMarkAllRead && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Đọc tất cả"
                disabled={busy}
                onPress={onMarkAllRead}
                className="py-1 px-2 rounded-full active:bg-muted"
              >
                <Text size="xs" bold className="text-primary">
                  Đọc tất cả
                </Text>
              </Pressable>
            )}
          </HStack>

          <Box className="h-px bg-border" />

          {mutationError && (
            <Text accessibilityRole="alert" size="xs" className="text-destructive">
              {mutationError}
            </Text>
          )}

          {status === 'loading' ? (
            <VStack space="sm" className="items-center py-6">
              <ActivityIndicator size="small" color={theme.colors.primary} />
              <Text size="xs" className="text-muted-foreground">
                Đang tải thông báo...
              </Text>
            </VStack>
          ) : status === 'error' ? (
            <VStack space="sm" className="items-center py-4">
              <Text accessibilityRole="alert" size="xs" className="text-destructive text-center">
                Không tải được thông báo.
              </Text>
              {onRetry && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Thử lại"
                  onPress={onRetry}
                  className="px-4 py-2 rounded-full bg-secondary active:bg-muted"
                >
                  <Text size="xs" bold className="text-secondary-foreground">
                    Thử lại
                  </Text>
                </Pressable>
              )}
            </VStack>
          ) : unreadItems.length === 0 ? (
            <VStack space="xs" className="items-center py-6">
              <Text size="sm" bold className="text-foreground">
                Chưa có thông báo mới
              </Text>
              <Text size="xs" className="text-muted-foreground text-center">
                Các cảnh báo mùa vụ và trạng thái ảnh sẽ xuất hiện tại đây.
              </Text>
            </VStack>
          ) : (
            <ScrollView style={styles.listScroll} showsVerticalScrollIndicator={false}>
              <VStack space="xs">
                {unreadItems.slice(0, 6).map((item) => (
                  <SwipeableShortcutRow
                    key={item.id}
                    item={item}
                    onSelect={onSelectItem}
                    onSwipeRead={onSwipeMarkRead}
                  />
                ))}
              </VStack>
            </ScrollView>
          )}

          <Box className="h-px bg-border" />

          <HStack className="items-center justify-between pt-0.5">
            {onOpenAll ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Xem tất cả"
                disabled={busy}
                onPress={onOpenAll}
                className="py-1.5 px-2.5 rounded-full active:bg-muted"
              >
                <Text size="xs" bold className="text-primary">
                  Xem tất cả
                </Text>
              </Pressable>
            ) : (
              <Box />
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Đóng"
              onPress={onClose}
              className="py-1.5 px-3 rounded-full active:bg-muted"
            >
              <Text size="xs" bold className="text-muted-foreground">
                Đóng
              </Text>
            </Pressable>
          </HStack>
        </Animated.View>
      </Box>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrimPressable: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  scrimFill: {
    flex: 1,
    backgroundColor: 'rgba(23, 37, 27, 0.24)',
  },
  activeBellAnchor: {
    position: 'absolute',
    width: 48,
    height: 48,
    borderRadius: 999,
    backgroundColor: theme.colors.surfaceMuted,
    borderColor: theme.colors.primary,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  popoverCard: {
    position: 'absolute',
    backgroundColor: theme.colors.surface,
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: 22,
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 12,
    gap: 10,
    shadowColor: '#17251B',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.16,
    shadowRadius: 28,
    elevation: 10,
  },
  listScroll: {
    maxHeight: 280,
  },
});
