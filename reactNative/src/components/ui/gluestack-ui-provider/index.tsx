import { useEffect, type ReactNode } from 'react';
import { View, type ViewProps } from 'react-native';
import { Uniwind } from 'uniwind';

export type GluestackThemeMode = 'light' | 'dark' | 'system';

export interface GluestackUIProviderProps extends ViewProps {
  mode?: GluestackThemeMode;
  children?: ReactNode;
}

/** Root Gluestack UI v5 provider binding UniWind semantic theme tokens. */
export function GluestackUIProvider({
  mode = 'light',
  className = '',
  children,
  ...props
}: GluestackUIProviderProps) {
  useEffect(() => {
    Uniwind.setTheme(mode);
  }, [mode]);

  return (
    <View className={`flex-1 bg-background ${className}`} {...props}>
      {children}
    </View>
  );
}
