import { useEffect, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { theme } from '@/theme/tokens';

type StatusKind = 'loading' | keyof typeof errorCopy;

const errorCopy = {
  network: { title: 'Chưa kết nối được', message: 'Kiểm tra kết nối mạng rồi thử lại.' },
  timeout: { title: 'Kết nối quá thời gian chờ', message: 'Phiên đã lưu vẫn được giữ. Bạn có thể thử lại.' },
  unavailable: { title: 'Chưa thể kiểm tra phiên', message: 'Vui lòng thử lại sau ít phút.' },
  'unsupported-account': {
    title: 'Tài khoản chưa được hỗ trợ',
    message: 'Hãy sử dụng bản web để truy cập bằng tài khoản này.',
  },
};

function BrandOrbit() {
  const [rotation] = useState(() => new Animated.Value(0));

  useEffect(() => {
    let active = true;
    let observedChange = false;
    const animation = Animated.loop(Animated.timing(rotation, {
      toValue: 1,
      duration: theme.startup.orbitDuration,
      easing: Easing.linear,
      useNativeDriver: true,
      isInteraction: false,
    }));
    function update(reduced: boolean) {
      animation.stop();
      rotation.setValue(0);
      if (!reduced) animation.start();
    }
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (reduced) => {
      observedChange = true;
      update(reduced);
    });
    void AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (active && !observedChange) update(reduced);
    }).catch(() => {
      // Keep the indicator static when the motion preference is unavailable.
    });
    return () => {
      active = false;
      subscription.remove();
      animation.stop();
    };
  }, [rotation]);

  return (
    <Animated.View
      importantForAccessibility="no"
      pointerEvents="none"
      style={[styles.orbitArc, { transform: [{ rotate: rotation.interpolate({
        inputRange: [0, 1], outputRange: ['0deg', '360deg'],
      }) }] }]}
    />
  );
}

export function StartupFrame({ children }: { children: ReactNode }) {
  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.scrollContent}>{children}</ScrollView>
    </SafeAreaView>
  );
}

function BrandMark() {
  return (
    <View style={styles.orbitTrack} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <BrandOrbit />
      <View style={styles.brandMark}>
        <Image
          accessible={false}
          source={require('../../../../assets/agrivision-leaf-mark.png')}
          resizeMode="contain"
          style={styles.brandLeaf}
        />
      </View>
    </View>
  );
}

export function SessionConfirmation({ title, message }: { title: string; message: string }) {
  return (
    <StartupFrame>
      <View testID="session-confirmation" style={styles.welcome} accessibilityViewIsModal>
        <BrandMark />
        <Text accessibilityRole="header" style={styles.welcomeTitle}>{title}</Text>
        <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={styles.successLabel}>{message}</Text>
      </View>
    </StartupFrame>
  );
}

function StartupWelcome() {
  return (
    <>
      <BrandMark />
      <Text accessibilityRole="header" style={styles.welcomeTitle}>Welcome to AgriAI</Text>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel="Đang kiểm tra phiên"
        accessibilityState={{ busy: true }}
        accessibilityLiveRegion="polite"
        style={styles.progress}
      >
        <Text style={styles.loadingLabel}>Đang kiểm tra phiên</Text>
      </View>
    </>
  );
}

function StartupError({ kind }: { kind: keyof typeof errorCopy }) {
  const { title, message } = errorCopy[kind];
  const icon = kind === 'network'
    ? require('../../../../assets/startup/network.png')
    : require('../../../../assets/startup/alert.png');

  return (
    <View style={styles.status} accessibilityLiveRegion="polite">
      <View style={styles.heading}>
        <Image accessible={false} source={icon} style={styles.icon} />
        <Text accessibilityRole="header" style={styles.title}>{title}</Text>
      </View>
      <Text style={styles.message}>{message}</Text>
    </View>
  );
}

export function StartupStatus({ kind, onRetry }: { kind: StatusKind; onRetry?: () => void }) {
  const loading = kind === 'loading';

  return (
    <View testID={loading ? 'startup-loading' : 'startup-error'} style={loading ? styles.welcome : styles.card}>
      {loading ? <StartupWelcome /> : <StartupError kind={kind} />}
      {onRetry && (
        <Pressable
          testID="startup-retry-button"
          accessibilityRole="button"
          accessibilityState={{ busy: loading, disabled: loading }}
          disabled={loading}
          onPress={onRetry}
          style={({ pressed }) => [styles.button, (pressed || loading) && styles.buttonFeedback]}
        >
          <Text style={styles.buttonLabel}>Thử lại</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  scrollContent: { flexGrow: 1, justifyContent: 'center', padding: theme.spacing.gutter },
  welcome: {
    width: '100%', maxWidth: theme.layout.compactWidth, alignSelf: 'center',
    alignItems: 'center', gap: theme.spacing.lg, paddingVertical: theme.spacing.xl,
  },
  orbitTrack: {
    width: theme.startup.orbitSize, height: theme.startup.orbitSize,
    borderRadius: theme.radius.pill, backgroundColor: theme.colors.surfaceMuted,
    alignItems: 'center', justifyContent: 'center',
  },
  orbitArc: {
    ...StyleSheet.absoluteFill,
    borderRadius: theme.radius.pill,
    borderWidth: theme.startup.orbitStroke,
    borderColor: 'transparent',
    borderTopColor: theme.colors.primary,
    borderRightColor: theme.colors.accent,
  },
  brandMark: {
    width: theme.startup.brandMarkSize, height: theme.startup.brandMarkSize,
    borderRadius: theme.radius.pill, backgroundColor: theme.colors.secondary,
    alignItems: 'center', justifyContent: 'center',
  },
  brandLeaf: { width: theme.startup.brandLeafSize, height: theme.startup.brandLeafSize },
  welcomeTitle: {
    ...theme.typography.display, color: theme.colors.primary, textAlign: 'center',
  },
  progress: { alignItems: 'center', gap: theme.spacing.sm },
  loadingLabel: { ...theme.typography.label, color: theme.colors.textMuted, textAlign: 'center' },
  successLabel: { ...theme.typography.subtitle, color: theme.colors.success, textAlign: 'center' },
  card: {
    width: '100%', maxWidth: theme.startup.cardMaxWidth, alignSelf: 'center',
    backgroundColor: theme.colors.surface, borderColor: theme.colors.border, borderWidth: 1,
    borderRadius: theme.radius.card, padding: theme.spacing.md, gap: theme.spacing.sm,
  },
  status: { gap: theme.spacing.sm },
  heading: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.control },
  icon: { width: theme.startup.iconSize, height: theme.startup.iconSize, flexShrink: 0 },
  title: { ...theme.typography.subtitle, flex: 1, color: theme.colors.text },
  message: { ...theme.typography.body, lineHeight: theme.startup.bodyLineHeight, color: theme.colors.textMuted },
  button: {
    minHeight: theme.layout.touchMin, padding: theme.spacing.control, alignItems: 'center',
    justifyContent: 'center', backgroundColor: theme.colors.secondary, borderRadius: theme.radius.pill,
  },
  buttonFeedback: { opacity: 0.8 },
  buttonLabel: { ...theme.typography.bodyStrong, color: theme.colors.onSecondary, textAlign: 'center' },
});
