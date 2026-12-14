import { useEffect, useState } from 'react';
import {
  AccessibilityInfo, Animated, Image, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';

import { theme } from '@/theme/tokens';
import { tomatoGlass } from '@/theme/tomatoGlass';

export type WelcomeIntent = 'guest-diagnosis' | 'login' | 'catalog' | 'account' | 'settings';

interface WelcomeScreenProps {
  onNavigate?: (intent: WelcomeIntent) => void;
  availableIntents?: readonly WelcomeIntent[];
}

const tg = tomatoGlass.colors;
const motionSpec = tomatoGlass.motion;

/** Landing page refactored to match Figma "Chào mừng · Android" (node 78:773). */
export function WelcomeScreen({ onNavigate, availableIntents }: WelcomeScreenProps = {}) {
  const { height } = useWindowDimensions();
  const [heroProgress] = useState(() => new Animated.Value(1));
  const [actionsProgress] = useState(() => new Animated.Value(1));
  const heroHeight = Math.max(240, Math.min(368, Math.round(height * 0.41)));

  useEffect(() => {
    let active = true;
    let animation: Animated.CompositeAnimation | null = null;
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((reduced) => {
        if (!active || reduced) return;
        heroProgress.setValue(0);
        actionsProgress.setValue(0);
        animation = Animated.parallel([
          Animated.timing(heroProgress, {
            toValue: 1,
            duration: motionSpec.entranceDuration,
            easing: motionSpec.easing,
            useNativeDriver: true,
          }),
          Animated.sequence([
            Animated.delay(motionSpec.staggerStep),
            Animated.timing(actionsProgress, {
              toValue: 1,
              duration: motionSpec.entranceDuration,
              easing: motionSpec.easing,
              useNativeDriver: true,
            }),
          ]),
        ]);
        animation.start();
      })
      .catch(() => {});
    return () => {
      active = false;
      animation?.stop();
    };
  }, [heroProgress, actionsProgress]);

  function action(intent: WelcomeIntent) {
    if (!onNavigate || (availableIntents && !availableIntents.includes(intent))) return undefined;
    return () => onNavigate(intent);
  }

  const login = action('login');
  const settings = action('settings');
  const diagnose = action('guest-diagnosis');
  const catalog = action('catalog');

  const heroMotionStyle = {
    opacity: heroProgress.interpolate({ inputRange: [0, 1], outputRange: [motionSpec.entranceOpacity, 1] }),
    transform: [{ translateY: heroProgress.interpolate({ inputRange: [0, 1], outputRange: [motionSpec.entranceDistance, 0] }) }],
  };
  const actionsMotionStyle = {
    opacity: actionsProgress.interpolate({ inputRange: [0, 1], outputRange: [motionSpec.entranceOpacity, 1] }),
    transform: [{ translateY: actionsProgress.interpolate({ inputRange: [0, 1], outputRange: [motionSpec.entranceDistance, 0] }) }],
  };

  return (
    <SafeAreaView testID="welcome-screen" style={styles.screen}>
      <StatusBar style="dark" />
      <View style={[styles.width, styles.header]}>
        <View accessible accessibilityLabel="AgriAI" style={styles.brand}>
          <Image
            accessible={false}
            source={require('../../../../assets/agrivision-leaf-mark.png')}
            style={styles.logo}
            resizeMode="contain"
          />
          <Text accessible={false} style={styles.brandName}>AgriAI</Text>
        </View>
        <View style={styles.headerActions}>
          <Pressable
            testID="welcome-login-button"
            accessibilityRole="button"
            accessibilityLabel="Đăng nhập"
            disabled={!login}
            accessibilityState={{ disabled: !login }}
            onPress={login}
            style={({ pressed }) => [styles.loginPill, !login && styles.disabledOutline, pressed && styles.pressed]}
          >
            <Text style={[styles.loginLabel, !login && styles.disabledLabel]}>Đăng nhập</Text>
          </Pressable>
          <Pressable
            testID="welcome-settings-button"
            accessibilityRole="button"
            accessibilityLabel="Cài đặt"
            disabled={!settings}
            accessibilityState={{ disabled: !settings }}
            onPress={settings}
            style={({ pressed }) => [styles.settingsButton, !settings && styles.disabledOutline, pressed && styles.pressed]}
          >
            <Text accessible={false} allowFontScaling={false} style={[styles.gear, !settings && styles.disabledLabel]}>⚙︎</Text>
          </Pressable>
        </View>
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={[styles.width, styles.page]}>
          <Animated.View style={[styles.heroFrame, { height: heroHeight }, heroMotionStyle]}>
            <Image
              testID="welcome-tomato-photo"
              accessible={false}
              source={require('../../../../assets/catalog/crops/tomato.webp')}
              resizeMode="cover"
              style={styles.heroPhoto}
            />
          </Animated.View>

          <Animated.View style={[styles.copyBlock, heroMotionStyle]}>
            <Text accessibilityRole="header" style={styles.headline}>
              {'Lá cà chua có\ndấu hiệu gì?'}
            </Text>
            <Text style={styles.subtitle}>
              Chụp một chiếc lá để kiểm tra dấu hiệu bệnh.
            </Text>
          </Animated.View>

          <Animated.View style={[styles.actions, actionsMotionStyle]}>
            <Pressable
              testID="welcome-diagnose-button"
              accessibilityRole="button"
              accessibilityLabel="Dùng thử quét AI"
              accessibilityHint="Mở màn hình quét lá bằng AI."
              accessibilityState={{ disabled: !diagnose }}
              disabled={!diagnose}
              onPress={diagnose}
              style={({ pressed }) => [
                styles.pillButton,
                styles.primaryButton,
                !diagnose && styles.disabledPrimary,
                pressed && styles.pressed,
              ]}
            >
              <Text style={[styles.primaryLabel, !diagnose && styles.disabledLabel]}>Kiểm tra lá</Text>
            </Pressable>

            <Pressable
              testID="welcome-catalog-button"
              accessibilityRole="button"
              accessibilityLabel="Tra cứu"
              accessibilityState={{ disabled: !catalog }}
              disabled={!catalog}
              onPress={catalog}
              style={({ pressed }) => [
                styles.pillButton,
                styles.secondaryButton,
                !catalog && styles.disabledOutline,
                pressed && styles.pressed,
              ]}
            >
              <Text style={[styles.secondaryLabel, !catalog && styles.disabledLabel]}>Tra cứu bệnh lá</Text>
            </Pressable>
          </Animated.View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: tg.canvas },
  width: { width: '100%', maxWidth: theme.layout.contentMaxWidth, alignSelf: 'center', paddingHorizontal: theme.spacing.gutter },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: theme.spacing.sm,
    paddingBottom: theme.spacing.control,
    gap: theme.spacing.sm,
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logo: { width: 32, height: 32 },
  brandName: { fontSize: 25, lineHeight: 30, fontWeight: '700', color: tg.ink },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  loginPill: {
    minHeight: 48,
    paddingHorizontal: 22,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: tg.outlineBorder,
    backgroundColor: tg.canvas,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loginLabel: { fontSize: 16, lineHeight: 20, fontWeight: '500', color: tg.ink },
  settingsButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: tg.outlineBorder,
    backgroundColor: tg.canvas,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gear: { fontSize: 20, color: tg.ink },
  scroll: { flex: 1 },
  scrollContent: { flexGrow: 1, paddingBottom: theme.spacing.lg },
  page: { flexGrow: 1, justifyContent: 'space-between', gap: theme.spacing.lg, paddingTop: theme.spacing.xs },
  heroFrame: {
    width: '100%',
    borderTopLeftRadius: 90,
    borderBottomRightRadius: 90,
    borderTopRightRadius: 22,
    borderBottomLeftRadius: 22,
    backgroundColor: tg.gardenCard,
    shadowColor: tg.warmShadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 10,
    elevation: 4,
    overflow: 'hidden',
  },
  heroPhoto: { width: '100%', height: '100%' },
  copyBlock: { gap: theme.spacing.sm, paddingTop: theme.spacing.xs },
  headline: { fontSize: 38, lineHeight: 45, fontWeight: '700', color: tg.ink, letterSpacing: -0.5 },
  subtitle: { fontSize: 16, lineHeight: 24, fontWeight: '400', color: tg.muted },
  actions: { gap: theme.spacing.control, paddingTop: theme.spacing.sm },
  pillButton: {
    width: '100%',
    minHeight: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.lg,
  },
  primaryButton: {
    backgroundColor: tg.actionBg,
    shadowColor: tg.actionShadow,
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 1,
    shadowRadius: 10,
    elevation: 4,
  },
  primaryLabel: { fontSize: 16, lineHeight: 22, fontWeight: '600', color: tg.actionOnPrimary },
  secondaryButton: {
    backgroundColor: tg.actionTint,
    borderWidth: 1,
    borderColor: tg.actionBorder,
  },
  secondaryLabel: { fontSize: 16, lineHeight: 22, fontWeight: '600', color: tg.actionInk },
  disabledPrimary: { backgroundColor: tg.cardBorder, shadowOpacity: 0, elevation: 0 },
  disabledOutline: { opacity: 0.55 },
  disabledLabel: { color: tg.muted },
  pressed: { opacity: 0.84 },
});
