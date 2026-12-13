'use client';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ViewEntrance } from '@/components/common/ViewEntrance';
import { Navbar } from './Navbar';
import { NotificationShortcut } from './NotificationShortcut';
import { MobileNavigation } from './MobileNavigation';
import { getAppRoute } from '@/lib/appRoutes';
import { useAuth, useFeedback } from '@/providers/AppContexts';
import { cn } from '@/lib/utils';

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { tab } = getAppRoute(pathname);
  const { profile, session, openAuthentication } = useAuth();
  const feedback = useFeedback();
  return (
    <div
      data-tomari=""
      className={cn(
        'relative flex min-h-screen flex-col overflow-x-clip bg-background font-sans text-foreground',
        session && 'pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-0',
      )}
    >
      <div className="relative z-10 flex min-h-screen flex-col">
        <a href="#main-content" className="skip-link">
          Đến nội dung chính
        </a>
        <Navbar
          currentTab={tab}
          unreadNotificationsCount={feedback.unreadCount ?? 0}
          onOpenNotifications={feedback.openNotifications}
          notificationShortcut={<NotificationShortcut feedback={feedback} />}
          userProfile={profile}
          isAuthenticated={Boolean(session)}
          onOpenLogin={() => openAuthentication('login')}
        />
        <main id="main-content" tabIndex={-1} className="min-w-0 flex-1 outline-none">
          <ViewEntrance key={pathname}>{children}</ViewEntrance>
        </main>
        <footer className="mt-10 border-t border-border bg-surface">
          <div className="mx-auto flex max-w-7xl flex-col gap-3 px-5 py-6 sm:px-8 md:flex-row md:items-center md:justify-between lg:px-12">
            <p className="text-sm font-semibold text-primary">Tomari · Nhật ký vườn cà chua</p>
            <Link
              href="/knowledge"
              className="inline-flex min-h-11 items-center font-semibold text-primary underline"
            >
              Tra cứu trích xuất
            </Link>
            <Link
              href="/medicines"
              className="inline-flex min-h-11 items-center font-semibold text-primary underline"
            >
              Tra cứu thuốc
            </Link>
          </div>
        </footer>
        {session && <MobileNavigation currentTab={tab} />}
      </div>
    </div>
  );
}
