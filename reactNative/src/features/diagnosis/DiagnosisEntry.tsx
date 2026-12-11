import { router, useIsFocused } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { CameraDiagnosisFlow } from '@/features/diagnosis/CameraDiagnosisFlow';

export function DiagnosisEntry({ trial = false }: { trial?: boolean }) {
  const focused = useIsFocused();
  if (!focused) {
    return (
      <View style={styles.placeholder}>
        <View style={styles.frame}>
          <Text style={styles.eyebrow}>QUÉT AI</Text>
          <Text style={styles.title}>Máy ảnh chẩn đoán lá cà chua</Text>
          <Text style={styles.hint}>Đưa lá vào khung hình khi mở tab</Text>
        </View>
      </View>
    );
  }

  return (
    <CameraDiagnosisFlow
      entry={trial ? 'trial' : 'standard'}
      embedded={!trial}
      onBack={() => (router.canGoBack() ? router.back() : router.replace(trial ? '/' : '/(tabs)/home'))}
    />
  );
}

const styles = StyleSheet.create({
  placeholder: {
    flex: 1,
    backgroundColor: '#171310',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  frame: {
    width: '100%',
    maxWidth: 300,
    aspectRatio: 0.85,
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    gap: 8,
  },
  eyebrow: {
    color: '#ff7d5c',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1.4,
  },
  title: {
    color: '#F5F2EC',
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
  hint: {
    color: 'rgba(245, 242, 236, 0.68)',
    fontSize: 13,
    textAlign: 'center',
  },
});
