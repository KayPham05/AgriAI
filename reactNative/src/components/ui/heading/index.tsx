import { Text as RNText, type TextProps as RNTextProps } from 'react-native';
import { tva } from '@gluestack-ui/utils/nativewind-utils';

const headingStyle = tva({
  base: 'text-foreground font-bold tracking-tight',
  variants: {
    size: {
      xs: 'text-sm',
      sm: 'text-base',
      md: 'text-lg',
      lg: 'text-xl',
      xl: 'text-2xl',
      '2xl': 'text-3xl',
      '3xl': 'text-4xl',
    },
    bold: {
      true: 'font-bold',
    },
    isTruncated: {
      true: 'truncate',
    },
  },
  defaultVariants: {
    size: 'lg',
  },
});

export interface HeadingProps extends RNTextProps {
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl';
  bold?: boolean;
  isTruncated?: boolean;
  className?: string;
}

/** Gluestack v5 semantic Heading component with header accessibility role. */
export function Heading({
  size,
  bold,
  isTruncated,
  className,
  accessibilityRole = 'header',
  ...props
}: HeadingProps) {
  return (
    <RNText
      accessibilityRole={accessibilityRole}
      numberOfLines={isTruncated ? 1 : props.numberOfLines}
      className={headingStyle({ size, bold, isTruncated, class: className })}
      {...props}
    />
  );
}
