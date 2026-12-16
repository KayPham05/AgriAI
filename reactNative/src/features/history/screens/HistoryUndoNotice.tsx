import { useEffect, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';

import { theme } from '@/theme/tokens';

export const UNDO_DURATION_MS = 6000;

interface Props {
  message: string;
  onUndo: () => void;
  reduceMotion: boolean;
  expiresAt?: number;
}

/** The timer and visual progress both start with the latest removal. */
export function HistoryUndoNotice({ message, onUndo, reduceMotion, expiresAt }: Props) {
  const [progress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const remaining = expiresAt === undefined ? UNDO_DURATION_MS : Math.min(UNDO_DURATION_MS, Math.max(0, expiresAt - Date.now()));
    progress.setValue(1 - remaining / UNDO_DURATION_MS);
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: remaining,
      easing: Easing.linear,
      useNativeDriver: false,
      isInteraction: false,
    });
    animation.start();
    return () => animation.stop();
  }, [progress, expiresAt]);

  const pulse = progress.interpolate({
    inputRange: [0, 4 / 6, 4.15 / 6, 4.36 / 6, 1],
    outputRange: [1, 1, 1.08, 1, 1],
  });

  return (
    <View style={styles.notice}>
      <Text accessibilityLiveRegion="polite" style={styles.message}>{message}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Hoàn tác" onPress={onUndo} style={styles.action}>
        <Animated.Text style={[styles.label, !reduceMotion && { transform: [{ scale: pulse }] }]}>Hoàn tác</Animated.Text>
      </Pressable>
      <View pointerEvents="none" style={styles.track}>
        <Animated.View style={{
          height: 2,
          width: progress.interpolate({ inputRange: [0, 1], outputRange: ['100%', '0%'] }),
          backgroundColor: progress.interpolate({
            inputRange: [0, 4 / 6, 1], outputRange: ['#FFB098', '#FFB098', '#FF4E3C'],
          }),
        }} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  notice: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#372D29', marginHorizontal: 16,
    marginBottom: 12, borderRadius: 14, minHeight: 50, paddingHorizontal: 14, paddingBottom: 3,
    width: '92%', maxWidth: theme.layout.contentMaxWidth, alignSelf: 'center' },
  message: { ...theme.typography.body, flex: 1, color: '#FFF7EF' },
  action: { minHeight: 46, minWidth: 76, alignItems: 'center', justifyContent: 'center' },
  label: { ...theme.typography.bodyStrong, color: '#FFB7A4' },
  track: { position: 'absolute', bottom: 3, left: 14, right: 14, height: 2, backgroundColor: '#6E5C54' },
});
