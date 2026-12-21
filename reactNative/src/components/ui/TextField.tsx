import { useState, type ComponentRef, type RefObject } from 'react';
import {
  type KeyboardTypeOptions,
  type ReturnKeyTypeOptions,
  type TextInput,
  type TextInputProps,
} from 'react-native';

import { Input as GluestackInput, InputField, InputSlot } from '@/components/ui/input';
import { Pressable } from '@/components/ui/pressable';
import { Text } from '@/components/ui/text';
import { VStack } from '@/components/ui/vstack';
import { theme } from '@/theme/tokens';

export interface TextFieldProps {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  helperText?: string;
  error?: string;
  secureTextEntry?: boolean;
  disabled?: boolean;
  multiline?: boolean;
  keyboardType?: KeyboardTypeOptions;
  autoComplete?: TextInputProps['autoComplete'];
  textContentType?: TextInputProps['textContentType'];
  autoCapitalize?: TextInputProps['autoCapitalize'];
  autoCorrect?: boolean;
  returnKeyType?: ReturnKeyTypeOptions;
  onSubmitEditing?: () => void;
  maxLength?: number;
  accessibilityHint?: string;
  inputRef?: RefObject<ComponentRef<typeof TextInput> | null>;
  testID?: string;
}

/** Accessible native text input supporting default, focused, error, disabled, and secure states. */
export function TextField({
  label,
  value,
  onChangeText,
  placeholder,
  helperText,
  error,
  secureTextEntry = false,
  disabled = false,
  multiline = false,
  keyboardType,
  autoComplete,
  textContentType,
  autoCapitalize = 'sentences',
  autoCorrect = true,
  returnKeyType,
  onSubmitEditing,
  maxLength,
  accessibilityHint,
  inputRef,
  testID,
}: TextFieldProps) {
  const [focused, setFocused] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const hasError = Boolean(error);

  return (
    <VStack space="sm">
      <Text size="sm" bold className="text-foreground">
        {label}
      </Text>
      <GluestackInput
        isFocused={focused && !hasError && !disabled}
        isInvalid={hasError}
        isDisabled={disabled}
        multiline={multiline}
      >
        <InputField
          ref={inputRef}
          testID={testID}
          accessibilityLabel={label}
          accessibilityHint={error ?? accessibilityHint ?? helperText}
          accessibilityState={{ disabled }}
          editable={!disabled}
          multiline={multiline}
          isDisabled={disabled}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={theme.colors.textMuted}
          secureTextEntry={secureTextEntry && !revealed}
          keyboardType={keyboardType}
          autoComplete={autoComplete}
          textContentType={textContentType}
          autoCapitalize={secureTextEntry ? 'none' : autoCapitalize}
          autoCorrect={secureTextEntry ? false : autoCorrect}
          returnKeyType={returnKeyType}
          onSubmitEditing={onSubmitEditing}
          maxLength={maxLength}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          className={multiline ? 'min-h-[100px] align-top' : undefined}
        />
        {secureTextEntry && (
          <InputSlot>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={revealed ? `Ẩn ${label.toLowerCase()}` : `Hiện ${label.toLowerCase()}`}
              accessibilityState={{ disabled }}
              disabled={disabled}
              onPress={() => setRevealed((prev) => !prev)}
              className="min-w-12 min-h-12 justify-center items-center px-3"
            >
              <Text size="sm" bold className="text-primary">
                {revealed ? 'Ẩn' : 'Hiện'}
              </Text>
            </Pressable>
          </InputSlot>
        )}
      </GluestackInput>
      {(error || helperText) && (
        <Text
          accessibilityRole={hasError ? 'alert' : undefined}
          accessibilityLiveRegion="polite"
          size="xs"
          className={hasError ? 'text-destructive' : 'text-muted-foreground'}
        >
          {error ?? helperText}
        </Text>
      )}
    </VStack>
  );
}

export const Input = TextField;
