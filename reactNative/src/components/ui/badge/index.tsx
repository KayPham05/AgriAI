import { Text, View, type TextProps, type ViewProps } from 'react-native';
import { tva, withStyleContext, useStyleContext } from '@gluestack-ui/utils/nativewind-utils';

const SCOPE = 'BADGE';

const badgeStyle = tva({
  base: 'flex-row items-center rounded-full px-2.5 py-1 self-start',
  variants: {
    action: {
      error: 'bg-destructive/15 border-destructive/30',
      warning: 'bg-warning-muted border-warning/30',
      success: 'bg-secondary border-border',
      info: 'bg-muted border-border',
      muted: 'bg-muted border-border',
    },
    variant: {
      solid: '',
      outline: 'border bg-card',
    },
    size: {
      sm: 'px-2 py-0.5',
      md: 'px-2.5 py-1',
      lg: 'px-3 py-1.5',
    },
  },
  defaultVariants: {
    action: 'info',
    variant: 'solid',
    size: 'md',
  },
});

const badgeTextStyle = tva({
  base: 'text-xs font-semibold',
  parentVariants: {
    action: {
      error: 'text-destructive',
      warning: 'text-warning',
      success: 'text-primary',
      info: 'text-primary',
      muted: 'text-muted-foreground',
    },
    size: {
      sm: 'text-2xs',
      md: 'text-xs',
      lg: 'text-sm',
    },
  },
  defaultVariants: {
    action: 'info',
    size: 'md',
  },
});

const Root = withStyleContext(View, SCOPE);

export interface BadgeProps extends ViewProps {
  action?: 'error' | 'warning' | 'success' | 'info' | 'muted';
  variant?: 'solid' | 'outline';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

/** Gluestack v5 Badge container. */
export function Badge({ action = 'info', variant = 'solid', size = 'md', className, ...props }: BadgeProps) {
  return (
    <Root
      context={{ action, variant, size }}
      className={badgeStyle({ action, variant, size, class: className })}
      {...props}
    />
  );
}

export interface BadgeTextProps extends TextProps {
  className?: string;
}

/** Gluestack v5 BadgeText inheriting parent action & size context. */
export function BadgeText({ className, ...props }: BadgeTextProps) {
  const { action, size } = useStyleContext(SCOPE);
  return <Text className={badgeTextStyle({ parentVariants: { action, size }, class: className })} {...props} />;
}
