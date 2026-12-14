import { useEffect, useRef, useState } from 'react';
import { Text } from 'react-native';
import { ActionButton } from '@/components/ui/ActionButton';
import { theme } from '@/theme/tokens';
import { matchesBookmark, readCatalogBookmarks, toggleCatalogBookmark, type CatalogBookmark } from './catalogBookmarks';

export function CatalogBookmarkButton({ category, id, title }: CatalogBookmark) {
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const active = useRef(false);
  const writing = useRef(false);

  useEffect(() => {
    active.current = true;
    let cancelled = false;
    void readCatalogBookmarks().then(records => {
      if (!cancelled) setSaved(records.some(record => matchesBookmark(record, { category, id })));
    }).catch(() => {
      if (!cancelled) setError('Chưa thể đọc mục đã lưu.');
    }).finally(() => {
      if (!cancelled) setBusy(false);
    });
    return () => { cancelled = true; active.current = false; };
  }, [category, id]);

  async function toggle() {
    if (writing.current) return;
    writing.current = true;
    setBusy(true);
    setError('');
    try {
      const trimmedTitle = title?.trim();
      const result = await toggleCatalogBookmark(trimmedTitle ? { category, id, title: trimmedTitle } : { category, id });
      if (active.current) {
        if (result === 'full') setError('Bạn đã lưu 25 mục. Hãy bỏ lưu một mục trước khi thêm.');
        else setSaved(result);
      }
    } catch {
      if (active.current) setError('Chưa thể cập nhật mục đã lưu. Vui lòng thử lại.');
    } finally {
      writing.current = false;
      if (active.current) setBusy(false);
    }
  }

  return <>
    <ActionButton testID="catalog-bookmark-button" label={saved ? 'Bỏ lưu mục này' : 'Lưu để xem lại'} variant="secondary" busy={busy} onPress={() => void toggle()} />
    {error ? <Text accessibilityRole="alert" style={{ ...theme.typography.caption, color: theme.colors.error }}>{error}</Text> : null}
  </>;
}
