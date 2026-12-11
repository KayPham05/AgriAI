import { Box } from '@/components/ui/box';
import { Heading } from '@/components/ui/heading';

export function AppHeader({ title }: { title: string }) {
  return (
    <Box className="min-h-12 justify-center px-5 pb-2">
      <Heading size="2xl" bold className="text-foreground">
        {title}
      </Heading>
    </Box>
  );
}
