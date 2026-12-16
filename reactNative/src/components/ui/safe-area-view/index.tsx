import { SafeAreaView as RNSafeAreaView, type SafeAreaViewProps } from 'react-native-safe-area-context';

import { theme } from '@/theme/tokens';

/** SafeAreaView guaranteed to fill its container with the AgriVision background. */
export function SafeAreaView({ style, ...props }: SafeAreaViewProps) {
  return (
    <RNSafeAreaView
      style={[{ flex: 1, backgroundColor: theme.colors.background }, style]}
      {...props}
    />
  );
}
