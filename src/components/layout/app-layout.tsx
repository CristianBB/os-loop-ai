'use client';

import { OnboardingGuard } from '@/components/onboarding/onboarding-guard';
import { SidebarNav } from '@/components/layout/sidebar-nav';

export function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <OnboardingGuard>
      <div className="grid h-screen grid-cols-[260px_1fr]">
        <nav className="h-full border-r border-sidebar-border bg-sidebar" aria-label="Main navigation">
          <SidebarNav />
        </nav>
        <main className="h-full overflow-hidden">
          {children}
        </main>
      </div>
    </OnboardingGuard>
  );
}
