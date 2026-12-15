'use client';
import { HistoryPage } from '@/views/HistoryPage';
import { useHistory, useAgriculturalProfiles } from '@/providers/AppContexts';
import { useAppNavigation } from '@/hooks/useAppNavigation';
export function HistoryRoute() {
  const { history, viewHistoryItem, deleteHistoryItem } = useHistory();
  const { profiles } = useAgriculturalProfiles();
  const { diagnose } = useAppNavigation();
  return (
    <HistoryPage
      history={history}
      profiles={profiles}
      onSelectResult={viewHistoryItem}
      onDeleteResult={deleteHistoryItem}
      onNavigateDiagnose={diagnose}
    />
  );
}
