import { Fragment } from 'react';
import { type ImageSourcePropType } from 'react-native';

import { AppHeader } from '@/components/ui/AppHeader';
import { Box } from '@/components/ui/box';
import { Card } from '@/components/ui/card';
import { ListRow } from '@/components/ui/ListRow';
import { SafeAreaView } from '@/components/ui/safe-area-view';
import { ScrollView } from '@/components/ui/scroll-view';
import { Text } from '@/components/ui/text';
import { VStack } from '@/components/ui/vstack';
import type { CatalogCategory } from '../catalogApi';

export type { CatalogCategory } from '../catalogApi';

const categories: readonly {
  id: CatalogCategory;
  title: string;
  subtitle: string;
  icon: ImageSourcePropType;
}[] = [
  { id: 'plants', title: 'Cây trồng', subtitle: 'Tên và thông tin cây trồng', icon: require('../../../../assets/shell/sprout.png') },
  { id: 'diseases', title: 'Bệnh và tình trạng', subtitle: 'Triệu chứng và hướng chăm sóc', icon: require('../../../../assets/shell/bug.png') },
  { id: 'medicines', title: 'Thuốc', subtitle: 'Thông tin tham khảo và nguồn', icon: require('../../../../assets/shell/pill.png') },
  { id: 'documents', title: 'Tài liệu', subtitle: 'Đọc hướng dẫn và kiến thức', icon: require('../../../../assets/shell/file-text.png') },
];

/** S26 Catalog landing screen built with Gluestack UI v5 semantic tokens. */
export function CatalogScreen({ onSelectCategory }: { onSelectCategory: (category: CatalogCategory) => void }) {
  return (
    <SafeAreaView edges={['top']}>
      <AppHeader title="Tra cứu" />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }} showsVerticalScrollIndicator={false}>
        <Box className="w-full max-w-[640px] self-center px-5 pt-3 pb-28">
          <VStack space="lg">
            <Text size="md" className="text-muted-foreground">
              Tìm thông tin về cây trồng, tình trạng và hướng chăm sóc.
            </Text>
            <Card variant="outline" size="sm" className="p-0 overflow-hidden">
              {categories.map((item, index) => (
                <Fragment key={item.id}>
                  {index > 0 && <Box className="h-px bg-border" />}
                  <ListRow
                    title={item.title}
                    subtitle={item.subtitle}
                    icon={item.icon}
                    onPress={() => onSelectCategory(item.id)}
                  />
                </Fragment>
              ))}
            </Card>
          </VStack>
        </Box>
      </ScrollView>
    </SafeAreaView>
  );
}
