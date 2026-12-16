import { View, type ViewProps } from 'react-native';
import { tva } from '@gluestack-ui/utils/nativewind-utils';

const vstackStyle = tva({
  base: 'flex-col',
  variants: {
    space: {
      xs: 'gap-1',
      sm: 'gap-2',
      md: 'gap-3',
      lg: 'gap-4',
      xl: 'gap-5',
      '2xl': 'gap-6',
      '3xl': 'gap-7',
      '4xl': 'gap-8',
    },
    reversed: {
      true: 'flex-col-reverse',
    },
  },
});

export interface VStackProps extends ViewProps {
  space?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl' | '4xl';
  reversed?: boolean;
  className?: string;
}

/** Gluestack v5 vertical stack with standardized spacing scale. */
export function VStack({ space, reversed, className, ...props }: VStackProps) {
  return <View className={vstackStyle({ space, reversed, class: className })} {...props} />;
}
