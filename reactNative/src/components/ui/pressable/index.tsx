import { Pressable as RNPressable, type PressableProps as RNPressableProps } from 'react-native';

export interface PressableProps extends RNPressableProps {
  className?: string;
}

/** Gluestack v5 Pressable wrapper. */
export function Pressable({ className = '', ...props }: PressableProps) {
  return <RNPressable className={className} {...props} />;
}
