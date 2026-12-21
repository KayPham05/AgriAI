import { Button as GluestackButton, ButtonSpinner, ButtonText } from '@/components/ui/button';
import { theme } from '@/theme/tokens';
import { tomatoGlass } from '@/theme/tomatoGlass';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'destructive';

export interface ActionButtonProps {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  accessibilityHint?: string;
  busy?: boolean;
  loading?: boolean;
  disabled?: boolean;
  testID?: string;
}

const VARIANT_MAP = {
  primary: 'solid',
  secondary: 'secondary',
  ghost: 'ghost',
  destructive: 'destructive',
} as const;

export function ActionButton({
  label,
  onPress,
  variant = 'primary',
  accessibilityHint,
  busy = false,
  loading = false,
  disabled: disabledProp = false,
  testID,
}: ActionButtonProps) {
  const isLoading = busy || loading;
  const disabled = disabledProp || isLoading || !onPress;
  const indicatorColor =
    variant === 'primary' ? tomatoGlass.colors.actionOnPrimary
      : variant === 'destructive' ? theme.colors.onPrimary : tomatoGlass.colors.actionInk;

  return (
    <GluestackButton
      testID={testID}
      variant={VARIANT_MAP[variant]}
      size="md"
      isDisabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, busy: isLoading }}
      accessibilityHint={accessibilityHint}
      onPress={disabled ? undefined : onPress}
    >
      {isLoading && <ButtonSpinner color={indicatorColor} />}
      <ButtonText>{label}</ButtonText>
    </GluestackButton>
  );
}

export const Button = ActionButton;
