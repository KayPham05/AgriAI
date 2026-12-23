import { fetch } from 'expo/fetch';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { TomatoPillButton } from '@/components/ui/TomatoPillButton';
import { authorized } from '@/features/account/accountApi';
import { useStartupSession } from '@/features/auth/StartupSession';
import { sessionToken } from '@/lib/storage/sessionToken';
import { theme } from '@/theme/tokens';

export function InitialPasswordGate() {
  const { session, isStartupWelcomePending } = useStartupSession();
  if (isStartupWelcomePending || session.status !== 'user' || !session.requiresPasswordSetup) return null;
  return <PasswordDialog key={session.userId} />;
}

function PasswordDialog() {
  const { session, completePasswordSetup, clearSession } = useStartupSession();
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef<AbortController | null>(null);

  useEffect(() => () => pending.current?.abort(), []);

  async function submit() {
    if (pending.current || session.status !== 'user') return;
    if (password.trim().length === 0 || password.length < 6) {
      setError('Mật khẩu phải có ít nhất 6 ký tự.');
      return;
    }
    if (password !== confirmation) {
      setError('Mật khẩu xác nhận không khớp.');
      return;
    }

    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setError('');
    try {
      const result = await authorized({
        ...sessionToken,
        apiOrigin: process.env.EXPO_PUBLIC_API_URL,
        allowHttp: __DEV__,
        request: fetch,
        signal: controller.signal,
      }, async ({ request }) => {
        const response = await request('/api/users/set-initial-password', 'POST', {
          newPassword: password, confirmPassword: confirmation,
        });
        if (response.status === 204) return { kind: 'saved' } as const;
        if (response.status === 401) return { kind: 'expired' } as const;
        if (response.status === 400) {
          const body: unknown = await response.json();
          if (body && typeof body === 'object' && 'message' in body && typeof body.message === 'string') {
            return { kind: 'invalid', message: body.message } as const;
          }
        }
        return { kind: 'error' } as const;
      });
      if (controller.signal.aborted) return;
      if (result.kind === 'saved') completePasswordSetup(session);
      else if (result.kind === 'expired') {
        if (!await clearSession(session.userId, 'expired')) setError('Phiên đăng nhập đã hết hạn. Vui lòng thử lại.');
      } else {
        setError(result.kind === 'invalid' ? result.message : 'Chưa thể lưu mật khẩu. Vui lòng thử lại.');
      }
    } finally {
      if (pending.current === controller) pending.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  return (
    <Modal transparent animationType="fade" onRequestClose={() => {}}>
      <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.center} keyboardShouldPersistTaps="handled">
          <View style={styles.card} accessibilityViewIsModal>
            <Text accessibilityRole="header" style={styles.heading}>Đặt mật khẩu</Text>
            <Text style={styles.body}>Đặt mật khẩu để hoàn tất đăng nhập.</Text>
            <TextInput accessibilityLabel="Mật khẩu mới" placeholder="Mật khẩu mới"
              placeholderTextColor={theme.colors.textMuted} autoComplete="new-password" secureTextEntry
              editable={!busy} value={password} onChangeText={setPassword} style={styles.input} />
            <TextInput accessibilityLabel="Xác nhận mật khẩu" placeholder="Xác nhận mật khẩu"
              placeholderTextColor={theme.colors.textMuted} autoComplete="new-password" secureTextEntry
              editable={!busy} value={confirmation} onChangeText={setConfirmation} style={styles.input} />
            {!!error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
            <TomatoPillButton label="Lưu mật khẩu" onPress={() => void submit()} busy={busy} />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: theme.colors.scrim },
  center: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: theme.spacing.gutter },
  card: {
    width: '100%', maxWidth: theme.layout.compactWidth, padding: theme.spacing.lg,
    borderRadius: theme.radius.card, backgroundColor: theme.colors.surface, gap: theme.spacing.control,
  },
  heading: { ...theme.typography.section, color: theme.colors.text },
  body: { ...theme.typography.body, color: theme.colors.textMuted },
  input: {
    minHeight: theme.layout.fieldMinHeight, borderWidth: 1, borderColor: theme.colors.controlOutline,
    borderRadius: theme.radius.input, paddingHorizontal: theme.spacing.control, color: theme.colors.text,
  },
  error: { ...theme.typography.caption, color: theme.colors.error },
});
