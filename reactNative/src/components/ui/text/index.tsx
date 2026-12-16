import { Text as RNText, type TextProps as RNTextProps } from 'react-native';
import { tva } from '@gluestack-ui/utils/nativewind-utils';

const textStyle = tva({
  base: 'text-foreground font-normal',
  variants: {
    size: {
      '2xs': 'text-2xs',
      xs: 'text-xs',
      sm: 'text-sm',
      md: 'text-base',
      lg: 'text-lg',
      xl: 'text-xl',
      '2xl': 'text-2xl',
      '3xl': 'text-3xl',
    },
    bold: {
      true: 'font-bold',
    },
    isTruncated: {
      true: 'truncate',
    },
  },
  defaultVariants: {
    size: 'md',
  },
});

export interface TextProps extends RNTextProps {
  size?: '2xs' | 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl';
  bold?: boolean;
  isTruncated?: boolean;
  className?: string;
}

/** Gluestack v5 semantic Text component. */
export function Text({ size, bold, isTruncated, className, ...props }: TextProps) {
  return (
    <RNText
      numberOfLines={isTruncated ? 1 : props.numberOfLines}
      className={textStyle({ size, bold, isTruncated, class: className })}
      {...props}
    />
  );
}
