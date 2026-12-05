import { Tabs } from 'expo-router';
import { useRef } from 'react';

import { SwipeNavigationView } from '@/components/navigation/SwipeNavigation';
import { navigateAdjacentTab, type TabNavigation } from '@/components/navigation/gesturePolicy';
import { TabGestureBar } from '@/components/navigation/TabGestureBar';

export default function TabsLayout() {
  const controllerRef = useRef<TabNavigation | null>(null);
  return (
    <Tabs
      screenOptions={{ headerShown: false, animation: 'shift' }}
      screenLayout={({ children }) => (
        <SwipeNavigationView mode="tab" onSwipe={(direction) => {
          if (controllerRef.current) navigateAdjacentTab(controllerRef.current, direction);
        }}>
          {children}
        </SwipeNavigationView>
      )}
      tabBar={(props) => <TabGestureBar {...props} controllerRef={controllerRef} />}
    >
      <Tabs.Screen name="home" options={{ title: 'Trang chủ' }} />
      <Tabs.Screen name="catalog" options={{ title: 'Tra cứu' }} />
      <Tabs.Screen name="diagnosis" options={{ title: 'Chẩn đoán' }} />
      <Tabs.Screen name="history" options={{ title: 'Lịch sử' }} />
      <Tabs.Screen name="account" options={{ title: 'Tài khoản' }} />
    </Tabs>
  );
}
