import { useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';

import { ActionButton } from '@/components/ui/ActionButton';
import { AppTabs } from '@/components/ui/AppTabs';
import type { AccountProfile, AccountResult } from '@/features/account/accountApi';
import type { AccountOverview } from '@/features/account/loadAccountOverview';
import type { GuestNotice } from '@/features/auth/StartupSession';
import { theme } from '@/theme/tokens';

export type AccountDestination = 'edit-account' | 'security' | 'profiles' | 'notifications' | 'help';
type AccountStat = 'scans' | 'saved' | 'profiles';

const chevron = require('../../../../assets/shell/chevron-right.png');
const groups = [
  {
    title: 'Tài khoản & nông nghiệp',
    items: [
      { id: 'edit-account', title: 'Thông tin cá nhân', subtitle: 'Tên hiển thị và ảnh đại diện', icon: require('../../../../assets/shell/user-round.png') },
      { id: 'security', title: 'Bảo mật', subtitle: 'Mật khẩu và xác minh hai bước', icon: require('../../../../assets/shell/lock-keyhole.png') },
      { id: 'profiles', title: 'Hồ sơ nông nghiệp', subtitle: 'Quản lý hồ sơ đã lưu', icon: require('../../../../assets/shell/sprout.png') },
    ],
  },
  {
    title: 'Ứng dụng & hỗ trợ',
    items: [
      { id: 'notifications', title: 'Thông báo', subtitle: 'Xem thông báo của bạn' },
      { id: 'help', title: 'Trợ giúp', subtitle: 'Hướng dẫn sử dụng và chính sách' },
    ],
  },
] as const;
const stats: readonly { id: AccountStat; title: string }[] = [
  { id: 'scans', title: 'Lần quét AI' }, { id: 'saved', title: 'Mục đã lưu' }, { id: 'profiles', title: 'Hồ sơ vườn' },
];
const notices: Record<GuestNotice, string> = {
  'account-deleted': 'Tài khoản đã được xóa. Lịch sử chẩn đoán được giữ dưới dạng ẩn danh.',
  expired: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
  unsupported: 'Tài khoản này chưa được hỗ trợ trên ứng dụng. Vui lòng dùng tài khoản người dùng.',
  'signed-out': 'Bạn đã đăng xuất.',
  'offline-sign-out': 'Đã đăng xuất trên thiết bị. Chưa xác nhận thu hồi phiên trên máy chủ.',
  'password-changed': 'Mật khẩu đã đổi. Vui lòng đăng nhập lại.',
};
const errors = {
  network: 'Không kết nối được. Kiểm tra mạng rồi thử lại.',
  timeout: 'Kết nối quá thời gian chờ. Bạn có thể thử lại.',
  service: 'Không thể tải tài khoản. Vui lòng thử lại.',
  storage: 'Không thể xóa phiên trên thiết bị. Vui lòng thử lại.',
};

type Props = {
  state?: AccountResult | { kind: 'loading' };
  overview?: AccountOverview;
  guest?: boolean;
  notice?: GuestNotice | null;
  onLogin?: () => void;
  onRegister?: () => void;
  onHome?: () => void;
  onHelp?: () => void;
  onRetry?: () => void;
  onLogout?: () => void;
  busy?: boolean;
  logoutError?: boolean;
  onOpenDestination?: (destination: AccountDestination) => void;
  onOpenStat?: (stat: AccountStat) => void;
  onDeletionStatus?: () => void;
  availableDestinations?: readonly AccountDestination[];
};

function ProfileCard({ profile, overview, onEdit, onOpenStat }: {
  profile: AccountProfile;
  overview?: AccountOverview;
  onEdit?: () => void;
  onOpenStat?: Props['onOpenStat'];
}) {
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const { fontScale, width } = useWindowDimensions();
  const stack = fontScale >= 1.45 || width < 320;
  const initials = profile.fullName.trim().split(/\s+/).slice(-2).map(word => Array.from(word)[0]).join('').toUpperCase();
  return (
    <View style={styles.card}>
      <View style={styles.identity}>
        {profile.avatarUri && profile.avatarUri !== failedUri ? (
          <Image source={{ uri: profile.avatarUri }} accessibilityRole="image" accessibilityLabel="Ảnh đại diện của bạn"
            style={styles.avatar} onError={() => setFailedUri(profile.avatarUri)} />
        ) : (
          <View style={[styles.avatar, styles.initials]}>
            <Text style={styles.initialsText} maxFontSizeMultiplier={1.4}>{initials}</Text>
          </View>
        )}
        <View style={styles.identityText}>
          <Text style={styles.name}>{profile.fullName}</Text>
          <Text selectable accessibilityLabel={`Email: ${profile.email}`} style={styles.caption}>{profile.email}</Text>
        </View>
        {onEdit && (
          <Pressable accessibilityRole="button" accessibilityLabel="Sửa thông tin cá nhân" onPress={onEdit}
            style={({ pressed }) => [styles.edit, pressed && styles.pressed]}>
            <Text accessible={false} allowFontScaling={false} style={styles.editGlyph}>✎</Text>
          </Pressable>
        )}
      </View>
      {(profile.avatarUnavailable || failedUri) && <Text style={styles.caption}>Chưa tải được ảnh đại diện.</Text>}
      <View style={[styles.stats, stack && styles.stackedStats]}>
        {stats.map(({ id, title }) => (
          <Pressable key={id} accessibilityRole={onOpenStat ? 'button' : undefined}
            accessibilityLabel={`${title}: ${overview?.[id] ?? 'Chưa có số liệu'}`}
            disabled={!onOpenStat} onPress={onOpenStat ? () => onOpenStat(id) : undefined}
            style={({ pressed }) => [styles.stat, stack && styles.stackedStat, pressed && styles.pressed]}>
            <Text style={[styles.statValue, id === 'saved' && styles.savedValue, id === 'profiles' && styles.profileValue]}>
              {overview?.[id] ?? '—'}
            </Text>
            <Text style={styles.statLabel}>{title}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function AccountRowIcon({ item }: { item: (typeof groups)[number]['items'][number] }) {
  return (
    <View accessible={false} style={[styles.rowIcon, item.id === 'edit-account' && styles.personalIcon]}>
      {'icon' in item ? (
        <Image accessible={false} source={item.icon}
          style={[styles.iconImage, item.id === 'security' ? styles.accentIcon : styles.greenIcon]} />
      ) : item.id === 'notifications' ? (
        <View style={styles.bell}>
          <View style={styles.bellBody} />
          <View style={styles.bellBase} />
        </View>
      ) : (
        <Text accessible={false} allowFontScaling={false} style={styles.helpIcon}>?</Text>
      )}
    </View>
  );
}

export function AccountScreen({
  state, overview, guest = true, notice = null, onLogin, onRegister, onHome, onRetry, onLogout,
  busy = false, logoutError = false, onOpenDestination, availableDestinations, onDeletionStatus, onHelp, onOpenStat,
}: Props = {}) {
  const loaded = state?.kind === 'loaded' ? state.profile : null;
  const loading = !guest && (state?.kind === 'loading' || busy);
  const error = state?.kind === 'error' ? errors[state.error] : undefined;
  const unread = overview?.unread;
  const unreadLabel = unread === 'some' ? 'Có mới' : unread ? `${unread} mới` : undefined;

  function destinationAction(destination: AccountDestination) {
    if (destination === 'help' && onHelp) return onHelp;
    return onOpenDestination && (!availableDestinations || availableDestinations.includes(destination))
      ? () => onOpenDestination(destination) : undefined;
  }

  return (
    <SafeAreaView testID="account-screen" edges={['top', 'left', 'right']} style={styles.screen}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.content}>
          <Text accessibilityRole="header" style={styles.title}>Tài khoản</Text>
          {guest ? (
            <>
              {notice && <Text accessibilityRole={notice === 'signed-out' ? 'text' : 'alert'}
                accessibilityLiveRegion="polite" style={styles.notice}>{notices[notice]}</Text>}
              <View style={styles.card}>
                <View style={styles.identity}>
                  <Image source={require('../../../../assets/account/guest-user.png')} accessible={false} style={styles.iconImage} />
                  <Text style={styles.guestTitle}>Bạn đang dùng với tư cách khách</Text>
                </View>
                <Text style={styles.body}>Đăng nhập để xem tài khoản và quản lý thông tin cá nhân.</Text>
                <ActionButton testID="account-guest-login-button" label="Đăng nhập" onPress={onLogin} />
                {onDeletionStatus && <ActionButton label="Kiểm tra yêu cầu xóa tài khoản" variant="ghost" onPress={onDeletionStatus} />}
                <ActionButton testID="account-guest-register-button" label="Đăng ký" variant="secondary" onPress={onRegister} />
              </View>
            </>
          ) : (
            <>
              {loading ? (
                <View style={styles.loading}>
                  <ActivityIndicator color={theme.colors.primary} />
                  <Text accessibilityLiveRegion="polite" style={styles.body}>{busy ? 'Đang đăng xuất…' : 'Đang tải tài khoản…'}</Text>
                </View>
              ) : loaded ? (
                <ProfileCard profile={loaded} overview={overview} onEdit={destinationAction('edit-account')} onOpenStat={onOpenStat} />
              ) : error ? (
                <View style={styles.card}>
                  <Text accessibilityRole="alert" style={styles.error}>{error}</Text>
                  <ActionButton label="Thử lại" onPress={onRetry} />
                </View>
              ) : null}
              {logoutError && !busy && <Text accessibilityRole="alert" style={styles.error}>{errors.storage}</Text>}
              {loaded && !busy && groups.map(group => (
                <View key={group.title} style={styles.group}>
                  <Text accessibilityRole="header" style={styles.groupTitle}>{group.title}</Text>
                  <View style={styles.groupCard}>
                    {group.items.map((item, index) => {
                      const action = destinationAction(item.id);
                      const badge = item.id === 'notifications' ? unreadLabel : undefined;
                      return (
                        <Pressable key={item.id} testID={`account-dest-${item.id}`} accessibilityRole="button" accessibilityLabel={item.title}
                          accessibilityHint={action ? [item.subtitle, badge].filter(Boolean).join('. ') : 'Chức năng chưa sẵn sàng.'}
                          accessibilityState={{ disabled: !action }} disabled={!action} onPress={action}
                          style={({ pressed }) => [styles.row, index > 0 && styles.separator, pressed && styles.pressed]}>
                          <AccountRowIcon item={item} />
                          <View style={styles.rowText}>
                            <View style={styles.rowHeading}>
                              <Text style={styles.rowTitle}>{item.title}</Text>
                              {badge && <Text style={styles.unreadBadge}>{badge}</Text>}
                            </View>
                            <Text style={styles.caption}>{item.subtitle}</Text>
                          </View>
                          <Image source={chevron} accessible={false} style={styles.chevron} />
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ))}
              <Pressable testID="account-logout-button" accessibilityRole="button" accessibilityLabel="Đăng xuất"
                accessibilityState={{ disabled: busy || !onLogout, busy }} disabled={busy || !onLogout}
                onPress={onLogout} style={({ pressed }) => [styles.logout, pressed && styles.pressed]}>
                {busy && <ActivityIndicator size="small" color={theme.colors.error} />}
                <Text style={styles.logoutLabel}>Đăng xuất</Text>
              </Pressable>
            </>
          )}
        </View>
      </ScrollView>
      {onHome && <AppTabs selected="account" onHome={onHome} busy={busy} />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  scroll: { flexGrow: 1, padding: theme.spacing.control, paddingBottom: theme.spacing.lg },
  content: { width: '100%', maxWidth: theme.layout.contentMaxWidth, alignSelf: 'center', gap: theme.spacing.control },
  title: { ...theme.typography.headerTitle, color: theme.colors.text },
  card: { padding: theme.spacing.control, gap: theme.spacing.control, borderWidth: 1, borderColor: theme.colors.border,
    borderRadius: theme.radius.media, backgroundColor: theme.colors.surface },
  identity: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.control },
  identityText: { flex: 1, gap: theme.spacing.xs, minWidth: 0 },
  avatar: { width: theme.catalog.relationPhotoSize, height: theme.catalog.relationPhotoSize, borderRadius: theme.radius.pill,
    borderWidth: 1, borderColor: theme.colors.secondary },
  initials: { alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.primary },
  initialsText: { ...theme.typography.subtitle, color: theme.colors.onPrimary },
  name: { ...theme.typography.subtitle, color: theme.colors.text },
  caption: { ...theme.typography.caption, color: theme.colors.textMuted },
  body: { ...theme.typography.body, color: theme.colors.textMuted },
  guestTitle: { ...theme.typography.subtitle, color: theme.colors.text, flex: 1 },
  edit: { width: theme.layout.touchMin, minHeight: theme.layout.touchMin, borderRadius: theme.radius.pill,
    borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.surfaceMuted, alignItems: 'center', justifyContent: 'center' },
  editGlyph: { ...theme.typography.subtitle, color: theme.colors.primary },
  stats: { flexDirection: 'row', gap: theme.spacing.sm, borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: theme.colors.border, paddingTop: theme.spacing.control },
  stackedStats: { flexDirection: 'column' },
  stat: { flex: 1, minHeight: theme.layout.touchMin, justifyContent: 'center', alignItems: 'center',
    padding: theme.spacing.xs, borderRadius: theme.radius.input, backgroundColor: theme.colors.surfaceMuted },
  stackedStat: { flex: 0 },
  statValue: { ...theme.typography.label, color: theme.colors.primary },
  savedValue: { color: theme.colors.primary },
  profileValue: { color: theme.colors.primary },
  statLabel: { ...theme.typography.caption, textAlign: 'center', color: theme.colors.text },
  group: { gap: theme.spacing.xs },
  groupTitle: { ...theme.typography.caption, fontWeight: '600', textTransform: 'uppercase',
    color: theme.colors.textMuted, paddingHorizontal: theme.spacing.xs },
  groupCard: { backgroundColor: theme.colors.surface, borderColor: theme.colors.border, borderWidth: 1,
    borderRadius: theme.radius.media, overflow: 'hidden' },
  row: { minHeight: theme.shell.rowMinHeight, flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: theme.spacing.control, paddingVertical: theme.spacing.sm, gap: theme.spacing.control },
  separator: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: theme.colors.border },
  rowText: { flex: 1, minWidth: 0, gap: theme.spacing.xs },
  rowHeading: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: theme.spacing.xs },
  rowTitle: { ...theme.typography.label, color: theme.colors.text, flexShrink: 1, fontWeight: '700' },
  rowIcon: { width: theme.spacing.xxl, height: theme.spacing.xxl, borderRadius: theme.radius.input,
    backgroundColor: theme.colors.surfaceMuted, justifyContent: 'center', alignItems: 'center' },
  personalIcon: { backgroundColor: theme.colors.secondary },
  iconImage: { width: theme.spacing.gutter, height: theme.spacing.gutter, resizeMode: 'contain' },
  accentIcon: { tintColor: theme.colors.primary },
  greenIcon: { tintColor: theme.colors.primary },
  bell: { alignItems: 'center', justifyContent: 'center' },
  bellBody: { width: theme.spacing.control, height: theme.spacing.control, borderColor: theme.colors.primary,
    borderWidth: 1, borderTopLeftRadius: theme.radius.input, borderTopRightRadius: theme.radius.input },
  bellBase: { width: theme.spacing.md, borderBottomWidth: 1, borderColor: theme.colors.primary },
  helpIcon: { ...theme.typography.caption, textAlign: 'center', width: theme.spacing.md,
    borderRadius: theme.radius.pill, borderWidth: 1, borderColor: theme.colors.primary, color: theme.colors.primary },
  unreadBadge: { ...theme.typography.caption, color: theme.colors.primary, backgroundColor: theme.colors.secondary,
    paddingHorizontal: theme.spacing.sm, borderRadius: theme.radius.pill, overflow: 'hidden' },
  chevron: { width: theme.spacing.md, height: theme.spacing.md, tintColor: theme.colors.textMuted },
  pressed: { opacity: theme.catalog.pressedOpacity },
  logout: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: theme.spacing.sm,
    minHeight: theme.layout.touchMin, padding: theme.spacing.sm, borderWidth: 1, borderRadius: theme.radius.input,
    backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
  logoutLabel: { ...theme.typography.label, color: theme.colors.error },
  loading: { gap: theme.spacing.control, alignItems: 'center', padding: theme.spacing.lg },
  error: { ...theme.typography.body, color: theme.colors.error },
  notice: { ...theme.typography.body, color: theme.colors.text },
});
