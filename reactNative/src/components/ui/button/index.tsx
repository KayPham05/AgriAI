import { ActivityIndicator, Pressable, Text, type PressableProps, type TextProps } from 'react-native';
import { tva, withStyleContext, useStyleContext } from '@gluestack-ui/utils/nativewind-utils';

const SCOPE = 'BUTTON';

const buttonStyle = tva({
  base: 'min-h-12 px-6 py-3 rounded-full flex-row items-center justify-center gap-2 border',
  variants: {
    variant: {
      solid: 'bg-primary border-primary active:opacity-90',
      secondary: 'bg-secondary border-secondary active:bg-muted',
      outline: 'bg-transparent border-border active:bg-muted',
      ghost: 'bg-transparent border-border active:bg-muted',
      destructive: 'bg-destructive border-destructive active:opacity-85',
      link: 'bg-transparent border-transparent px-2',
    },
    size: {
      sm: 'min-h-10 px-4 py-2',
      md: 'min-h-12 px-6 py-3',
      lg: 'min-h-14 px-7 py-3.5',
    },
    isDisabled: {
      true: 'bg-muted border-border opacity-85',
    },
  },
  defaultVariants: {
    variant: 'solid',
    size: 'md',
  },
});

const buttonTextStyle = tva({
  base: 'text-base font-semibold text-center',
  parentVariants: {
    variant: {
      solid: 'text-primary-foreground',
      secondary: 'text-secondary-foreground',
      outline: 'text-primary',
      ghost: 'text-primary',
      destructive: 'text-primary-foreground',
      link: 'text-primary',
    },
    isDisabled: {
      true: 'text-muted-foreground',
    },
  },
  defaultVariants: {
    variant: 'solid',
  },
});

const Root = withStyleContext(Pressable, SCOPE);

export interface ButtonProps extends PressableProps {
  variant?: 'solid' | 'secondary' | 'outline' | 'ghost' | 'destructive' | 'link';
  size?: 'sm' | 'md' | 'lg';
  isDisabled?: boolean;
  className?: string;
}

/** Gluestack v5 Button compound root. */
export function Button({
  variant = 'solid',
  size = 'md',
  isDisabled = false,
  disabled,
  className,
  ...props
}: ButtonProps) {
  const effectiveDisabled = Boolean(isDisabled || disabled);
  return (
    <Root
      disabled={effectiveDisabled}
      context={{ variant, size, isDisabled: effectiveDisabled }}
      className={buttonStyle({ variant, size, isDisabled: effectiveDisabled, class: className })}
      {...props}
    />
  );
}

export interface ButtonTextProps extends TextProps {
  className?: string;
}

/** Gluestack v5 ButtonText inheriting parent variant & disabled state. */
export function ButtonText({ className, ...props }: ButtonTextProps) {
  const { variant, isDisabled } = useStyleContext(SCOPE);
  return (
    <Text
      className={buttonTextStyle({ parentVariants: { variant, isDisabled }, class: className })}
      {...props}
    />
  );
}

export function ButtonSpinner({ color }: { color?: string }) {
  return <ActivityIndicator size="small" color={color} />;
}
