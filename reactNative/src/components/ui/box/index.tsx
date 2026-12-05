import { View, type ViewProps } from 'react-native';

export interface BoxProps extends ViewProps {
  className?: string;
}

/** Gluestack v5 Box layout container. */
export function Box({ className = '', ...props }: BoxProps) {
  return <View className={className} {...props} />;
}
