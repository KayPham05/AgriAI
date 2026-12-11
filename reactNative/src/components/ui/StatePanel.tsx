import { ActivityIndicator } from 'react-native';

import { ActionButton } from '@/components/ui/ActionButton';
import { Box } from '@/components/ui/box';
import { Card } from '@/components/ui/card';
import { Heading } from '@/components/ui/heading';
import { HStack } from '@/components/ui/hstack';
import { Text } from '@/components/ui/text';
import { VStack } from '@/components/ui/vstack';
import { theme } from '@/theme/tokens';

export type StatePanelKind = 'loading' | 'empty' | 'error';

export interface StatePanelProps {
  kind: StatePanelKind;
  title: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
  busy?: boolean;
}

/** Unified feedback panel for loading, empty, and error states without fake progress. */
export function StatePanel({
  kind,
  title,
  message,
  actionLabel,
  onAction,
  secondaryActionLabel,
  onSecondaryAction,
  busy = false,
}: StatePanelProps) {
  const isError = kind === 'error';
  const isLoading = kind === 'loading';

  return (
    <Card
      variant="outline"
      size="md"
      accessibilityLiveRegion="polite"
      className={isError ? 'border-destructive' : 'border-border'}
    >
      <VStack space="md">
        <HStack space="md" className="items-center">
          {isLoading && <ActivityIndicator size="small" color={theme.colors.primary} />}
          {isError && (
            <Box className="w-6 h-6 rounded-full bg-destructive items-center justify-center">
              <Text accessible={false} size="xs" bold className="text-primary-foreground">
                !
              </Text>
            </Box>
          )}
          <Heading size="md" className="flex-1 text-foreground">
            {title}
          </Heading>
        </HStack>
        <Text
          accessibilityRole={isError ? 'alert' : undefined}
          size="md"
          className="text-muted-foreground"
        >
          {message}
        </Text>
        {actionLabel && (
          <ActionButton
            label={actionLabel}
            onPress={onAction}
            busy={busy}
            variant="primary"
          />
        )}
        {secondaryActionLabel && (
          <ActionButton
            label={secondaryActionLabel}
            onPress={onSecondaryAction}
            variant="secondary"
          />
        )}
      </VStack>
    </Card>
  );
}

export function LoadingState(props: Omit<StatePanelProps, 'kind'>) {
  return <StatePanel kind="loading" {...props} />;
}

export function EmptyState(props: Omit<StatePanelProps, 'kind'>) {
  return <StatePanel kind="empty" {...props} />;
}

export function ErrorState(props: Omit<StatePanelProps, 'kind'>) {
  return <StatePanel kind="error" {...props} />;
}
