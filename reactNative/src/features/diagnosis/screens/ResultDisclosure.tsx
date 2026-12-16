import { useState, type ReactNode } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { tomatoGlass } from '@/theme/tomatoGlass';
import { theme } from '@/theme/tokens';

export function ResultDisclosure({ title, children }: { title: string; children: ReactNode }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={() => setExpanded(previous => !previous)}
        style={({ pressed }) => [styles.trigger, pressed && styles.pressed]}
      >
        <Text style={styles.title}>{title}</Text>
        <Image
          accessible={false}
          source={require('../../../../assets/shell/chevron-right.png')}
          style={[styles.chevron, expanded && styles.chevronExpanded]}
        />
      </Pressable>
      {expanded && <View style={styles.content}>{children}</View>}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.input,
  },
  trigger: {
    minHeight: theme.layout.touchMin,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  pressed: { opacity: 0.7 },
  title: { ...theme.typography.bodyStrong, color: theme.colors.text, flex: 1 },
  chevron: { width: 16, height: 16, tintColor: tomatoGlass.colors.crimson, transform: [{ rotate: '90deg' }] },
  chevronExpanded: { transform: [{ rotate: '-90deg' }] },
  content: { paddingHorizontal: theme.spacing.md, paddingBottom: theme.spacing.md, gap: theme.spacing.sm },
});
