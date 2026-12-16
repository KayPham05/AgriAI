import type { ComponentPropsWithRef } from 'react';
import { TextInput, View, type ViewProps } from 'react-native';
import { tva } from '@gluestack-ui/utils/nativewind-utils';

const inputStyle = tva({
  base: 'flex-row items-center min-h-[52px] rounded-xl border border-input bg-card px-3',
  variants: {
    isFocused: {
      true: 'border-ring border-2',
    },
    isInvalid: {
      true: 'border-destructive border-2',
    },
    isDisabled: {
      true: 'bg-muted opacity-75',
    },
    multiline: {
      true: 'min-h-[112px] items-start py-2',
    },
  },
});

const inputFieldStyle = tva({
  base: 'flex-1 text-base text-foreground py-2',
  variants: {
    isDisabled: {
      true: 'text-muted-foreground',
    },
  },
});

export interface InputProps extends ViewProps {
  isFocused?: boolean;
  isInvalid?: boolean;
  isDisabled?: boolean;
  multiline?: boolean;
  className?: string;
}

/** Gluestack v5 Input container. */
export function Input({ isFocused, isInvalid, isDisabled, multiline, className, ...props }: InputProps) {
  return (
    <View
      className={inputStyle({ isFocused, isInvalid, isDisabled, multiline, class: className })}
      {...props}
    />
  );
}

export interface InputFieldProps extends ComponentPropsWithRef<typeof TextInput> {
  isDisabled?: boolean;
  className?: string;
}

/** Gluestack v5 InputField text input. */
export function InputField({ isDisabled, className, ...props }: InputFieldProps) {
  return <TextInput className={inputFieldStyle({ isDisabled, class: className })} {...props} />;
}

export function InputSlot({ className = '', ...props }: ViewProps & { className?: string }) {
  return <View className={`justify-center items-center ${className}`} {...props} />;
}
