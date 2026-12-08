import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';

interface TabsSwipeLockContextValue {
  locked: boolean;
  setLocked: (locked: boolean) => void;
}

const TabsSwipeLockContext = createContext<TabsSwipeLockContextValue>({
  locked: false,
  setLocked: () => {},
});

export function TabsSwipeLockProvider({ children }: { children: ReactNode }) {
  const [locked, setLocked] = useState(false);
  const value = useMemo(() => ({ locked, setLocked }), [locked]);
  return <TabsSwipeLockContext.Provider value={value}>{children}</TabsSwipeLockContext.Provider>;
}

export function useTabsSwipeLock() {
  return useContext(TabsSwipeLockContext);
}
