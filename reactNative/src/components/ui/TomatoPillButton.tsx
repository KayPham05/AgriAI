import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Animated, Easing, Image, Pressable, StyleSheet, Text, type ImageSourcePropType } from 'react-native';

import { tomatoGlass } from '@/theme/tomatoGlass';

const tg = tomatoGlass.colors;

export interface TomatoPillButtonProps {
  label: string;
  onPress?: () => void;
  variant?: 'primary' | 'secondary';
  tone?: 'brand' | 'result';
  icon?: ImageSourcePropType;
  busy?: boolean;
  disabled?: boolean;
  accessibilityHint?: string;
  testID?: string;
}

/** Pill CTA button matching Tomato Glass Figma auth & result buttons (height 50-52, radius 26). */
export function TomatoPillButton({
  label,
  onPress,
  variant = 'primary',
  tone = 'brand',
  icon,
  busy = false,
  disabled: disabledProp = false,
  accessibilityHint,
  testID,
}: TomatoPillButtonProps) {
  const disabled = disabledProp || busy || !onPress;
  const isPrimary = variant === 'primary';
  const isResult = tone === 'result';
  const [press] = useState(() => new Animated.Value(0));
  const reduceMotion = useRef(true);

  useEffect(() => {
    if (!isResult) return;
    let active = true;
    let observed = false;
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', reduced => {
      observed = true;
      reduceMotion.current = reduced;
      if (reduced) press.setValue(0);
    });
    void AccessibilityInfo.isReduceMotionEnabled().then(reduced => {
      if (active && !observed) reduceMotion.current = reduced;
    }).catch(() => {});
    return () => {
      active = false;
      subscription.remove();
      press.stopAnimation();
    };
  }, [isResult, press]);

  useEffect(() => {
    if (disabled) press.setValue(0);
  }, [disabled, press]);

  function animatePress(pressed: boolean) {
    if (reduceMotion.current) return;
    const animation = pressed
      ? Animated.timing(press, { toValue: 1, duration: 90, easing: Easing.out(Easing.quad), useNativeDriver: true })
      : Animated.spring(press, { toValue: 0, speed: 20, bounciness: 5, useNativeDriver: true });
    animation.start();
  }

  const color = isPrimary ? tg.actionOnPrimary : tg.actionInk;

  const button = (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled, busy }}
      disabled={disabled}
      onPress={disabled ? undefined : onPress}
      onPressIn={isResult ? () => animatePress(true) : undefined}
      onPressOut={isResult ? () => animatePress(false) : undefined}
      style={({ pressed }) => [
        styles.button,
        isPrimary ? styles.primary : styles.secondary,
        pressed && !disabled && isPrimary && styles.primaryPressed,
        disabled && (isPrimary ? styles.primaryDisabled : styles.secondaryDisabled),
        pressed && !disabled && !isPrimary && styles.pressed,
      ]}
    >
      {busy && <ActivityIndicator color={color} size="small" />}
      {!busy && icon && <Animated.View style={{ transform: [{ scale: press.interpolate({ inputRange: [0, 1], outputRange: [1, 0.9] }) }] }}>
        <Image accessible={false} source={icon} style={[styles.icon, { tintColor: color }]} />
      </Animated.View>}
      <Text style={[styles.label, { color }]}>
        {label}
      </Text>
    </Pressable>
  );

  if (!isResult) return button;
  const scale = press.interpolate({ inputRange: [0, 1], outputRange: [1, 0.975] });
  return <Animated.View style={{ transform: [{ scale }] }}>{button}</Animated.View>;
}

const styles = StyleSheet.create({
  button: {
    width: '100%',
    minHeight: 50,
    borderRadius: 25,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 20,
  },
  primary: {
    backgroundColor: tg.actionBg,
    shadowColor: tg.actionShadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 3,
  },
  secondary: {
    backgroundColor: tg.actionTint,
    borderWidth: 1,
    borderColor: tg.actionBorder,
  },
  primaryDisabled: { opacity: 0.55, shadowOpacity: 0, elevation: 0 },
  secondaryDisabled: { opacity: 0.55 },
  pressed: { opacity: 0.84 },
  label: { fontSize: 16, lineHeight: 22, fontWeight: '600' },
  primaryPressed: { backgroundColor: tg.actionPressed, elevation: 1, shadowOpacity: 0.1 },
  icon: { width: 20, height: 20 },
});
