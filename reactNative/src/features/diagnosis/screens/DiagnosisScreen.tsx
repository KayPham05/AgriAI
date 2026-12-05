import { useState } from 'react';
import { Image } from 'react-native';

import { ActionButton } from '@/components/ui/ActionButton';
import { Badge, BadgeText } from '@/components/ui/badge';
import { Box } from '@/components/ui/box';
import { Card } from '@/components/ui/card';
import { Heading } from '@/components/ui/heading';
import { HStack } from '@/components/ui/hstack';
import { SafeAreaView } from '@/components/ui/safe-area-view';
import { ScrollView } from '@/components/ui/scroll-view';
import { StatePanel } from '@/components/ui/StatePanel';
import { Text } from '@/components/ui/text';
import { VStack } from '@/components/ui/vstack';
import type { SelectedLeafImage } from '@/features/diagnosis/diagnosisDraft';
import type { ImagePickOutcome, ImageSourceAdapter } from '@/features/diagnosis/imageSource';
import { theme } from '@/theme/tokens';

export interface DiagnosisScreenProps {
  onCapture?: () => void;
  onPickLibrary?: () => void;
  adapter?: ImageSourceAdapter;
  onImageSelected?: (image: SelectedLeafImage) => void;
}

/** S11 image source selection supporting camera/library permissions without touching prior draft on cancel. */
export function DiagnosisScreen({
  onCapture,
  onPickLibrary,
  adapter,
  onImageSelected,
}: DiagnosisScreenProps = {}) {
  const [busySource, setBusySource] = useState<'camera' | 'library' | null>(null);
  const [permissionNotice, setPermissionNotice] = useState<string>();
  const [unavailableNotice, setUnavailableNotice] = useState<string>();
  const unavailableHint = 'Chức năng đang được chuẩn bị.';

  async function handlePick(source: 'camera' | 'library') {
    if (busySource) return;
    if (source === 'camera' && onCapture) {
      onCapture();
      return;
    }
    if (source === 'library' && onPickLibrary) {
      onPickLibrary();
      return;
    }
    if (!adapter) return;

    setBusySource(source);
    setPermissionNotice(undefined);
    setUnavailableNotice(undefined);
    try {
      const outcome: ImagePickOutcome = await (
        source === 'camera' ? adapter.pickFromCamera() : adapter.pickFromLibrary()
      );
      if (outcome.kind === 'selected') {
        onImageSelected?.(outcome.image);
      } else if (outcome.kind === 'permission-denied') {
        setPermissionNotice(
          outcome.source === 'camera'
            ? 'Cho phép camera trong Cài đặt để chụp ảnh lá.'
            : 'Cho phép quyền truy cập ảnh trong Cài đặt để chọn ảnh lá.',
        );
      } else if (outcome.kind === 'unavailable') {
        setUnavailableNotice(outcome.message);
      }
    } catch {
      setUnavailableNotice('Không thể mở trình chọn ảnh lúc này. Vui lòng thử lại.');
    } finally {
      setBusySource(null);
    }
  }

  const cameraAction = (onCapture || adapter) ? () => void handlePick('camera') : undefined;
  const libraryAction = (onPickLibrary || adapter) ? () => void handlePick('library') : undefined;

  return (
    <SafeAreaView edges={['top']}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }} showsVerticalScrollIndicator={false}>
        <Box className="w-full max-w-[640px] self-center px-5 pt-2 pb-28">
          <VStack space="md">
            <HStack space="md" className="items-center justify-between">
              <VStack space="xs" className="flex-1">
                <Text size="xs" bold className="text-primary">
                  Chẩn đoán AI
                </Text>
                <Heading size="xl" bold className="text-foreground">
                  Chẩn đoán
                </Heading>
              </VStack>
              <Badge action="info" variant="outline" size="md">
                <BadgeText>1 ảnh / lượt</BadgeText>
              </Badge>
            </HStack>

            <Card variant="filled" size="lg" className="rounded-3xl border-[1.5px] items-center py-7">
              <VStack space="md" className="items-center w-full">
                <Box className="w-[72px] h-[72px] rounded-full bg-primary items-center justify-center">
                  <Image
                    source={require('../../../../assets/shell/camera.png')}
                    accessible={false}
                    style={{ width: 32, height: 32, tintColor: theme.colors.onPrimary }}
                  />
                </Box>
                <VStack space="xs" className="items-center px-2">
                  <Heading size="lg" className="text-foreground text-center">
                    Đặt 1 lá rõ nét vào giữa khung
                  </Heading>
                  <Text size="sm" className="text-muted-foreground text-center">
                    Ánh sáng tự nhiên, tránh bóng tay hoặc nền rối để AI nhận diện chính xác hơn.
                  </Text>
                </VStack>
              </VStack>
            </Card>

            <HStack space="sm" className="flex-wrap">
              {['Đủ sáng', 'Lấy nét lá', 'JPEG / PNG ≤ 15MB'].map((tip) => (
                <Badge key={tip} action="muted" variant="outline" size="sm">
                  <BadgeText className="text-foreground">{tip}</BadgeText>
                </Badge>
              ))}
            </HStack>

            <VStack space="md" className="pt-1">
              <ActionButton
                label="Chụp ảnh"
                busy={busySource === 'camera'}
                disabled={busySource === 'library'}
                onPress={cameraAction}
                accessibilityHint={cameraAction ? 'Mở máy ảnh để chụp một lá cây.' : unavailableHint}
              />
              <ActionButton
                label="Chọn thư viện"
                variant="secondary"
                busy={busySource === 'library'}
                disabled={busySource === 'camera'}
                onPress={libraryAction}
                accessibilityHint={libraryAction ? 'Chọn một ảnh lá từ thư viện thiết bị.' : unavailableHint}
              />
            </VStack>

          {permissionNotice && (
            <StatePanel
              kind="error"
              title="Cần cấp quyền truy cập"
              message={permissionNotice}
              actionLabel="Mở Cài đặt"
              onAction={adapter ? () => void adapter.openSettings() : undefined}
              secondaryActionLabel="Chọn thư viện"
              onSecondaryAction={libraryAction}
            />
          )}

          {unavailableNotice && (
            <StatePanel
              kind="error"
              title="Chưa thể mở ảnh"
              message={unavailableNotice}
            />
          )}

          {!cameraAction && !libraryAction && (
            <Text size="xs" className="text-muted-foreground text-center">
              Chụp và phân tích ảnh lá đang được chuẩn bị.
            </Text>
          )}
          </VStack>
        </Box>
      </ScrollView>
    </SafeAreaView>
  );
}
