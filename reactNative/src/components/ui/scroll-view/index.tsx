import { ScrollView as RNScrollView, type ScrollViewProps as RNScrollViewProps } from 'react-native';

export interface ScrollViewProps extends RNScrollViewProps {
  className?: string;
}

/** Gluestack v5 ScrollView wrapper preserving flex sizing when no className is passed. */
export function ScrollView({ className, style, ...props }: ScrollViewProps) {
  return (
    <RNScrollView
      {...(className ? { className } : {})}
      style={[{ flex: 1 }, style]}
      {...props}
    />
  );
}
