import { useEffect, useState } from 'react';
import { StyleSheet, Text, View, type Animated } from 'react-native';

import { theme } from '@/theme/tokens';
import { tomatoGlass } from '@/theme/tomatoGlass';

export const symptomRevealDuration = 1200;

export function getSymptomPreview(symptom?: string) {
  const firstSentence = symptom?.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? symptom;
  return firstSentence && firstSentence.length > 120 ? firstSentence.slice(0, 117).trimEnd() + '…' : firstSentence;
}

export function ResultSymptomPreview({
  text, clock, start,
}: { text: string; clock?: Animated.Value; start: number }) {
  const characters = Array.from(text.normalize('NFC'));
  const length = characters.length;
  const [shown, setShown] = useState(clock ? 0 : length);

  useEffect(() => {
    if (!clock) return;
    const subscription = clock.addListener(({ value }) => {
      const portion = Math.max(0, Math.min(1, (value - start) / symptomRevealDuration));
      setShown(Math.floor(portion * length));
    });
    return () => clock.removeListener(subscription);
  }, [clock, length, start]);

  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.title}>Dấu hiệu trên lá</Text>
      {clock ? (
        <View accessible accessibilityLabel={text}>
          <Text accessible={false} importantForAccessibility="no" style={[styles.text, styles.measure]}>{text}</Text>
          <Text accessible={false} importantForAccessibility="no" style={[styles.text, styles.reveal]}>
            {characters.slice(0, shown).join('')}
          </Text>
        </View>
      ) : <Text style={styles.text}>{text}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: tomatoGlass.colors.resultSigns, borderRadius: 15, padding: 14, gap: 4 },
  title: { ...theme.typography.bodyStrong, color: tomatoGlass.colors.resultMuted },
  text: { ...theme.typography.body, color: theme.colors.text },
  measure: { opacity: 0 },
  reveal: { position: 'absolute', left: 0, right: 0, top: 0 },
});
