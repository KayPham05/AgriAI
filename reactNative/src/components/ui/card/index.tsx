import { View, type ViewProps } from 'react-native';
import { tva } from '@gluestack-ui/utils/nativewind-utils';

const cardStyle = tva({
  base: 'rounded-2xl bg-card',
  variants: {
    variant: {
      elevated: 'bg-card border border-border',
      outline: 'border border-border bg-card',
      ghost: 'bg-transparent',
      filled: 'bg-muted border border-accent',
    },
    size: {
      sm: 'p-3',
      md: 'p-4',
      lg: 'p-5',
    },
  },
  defaultVariants: {
    variant: 'outline',
    size: 'md',
  },
});

export interface CardProps extends ViewProps {
  variant?: 'elevated' | 'outline' | 'ghost' | 'filled';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

/** Gluestack v5 Card surface container. */
export function Card({ variant, size, className, ...props }: CardProps) {
  return <View className={cardStyle({ variant, size, class: className })} {...props} />;
}
