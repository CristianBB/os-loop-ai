'use client';

import { cn } from '@/lib/ui/cn';
import { SidebarNav } from '@/components/layout/sidebar-nav';
import { WorkspacePanel } from '@/components/layout/workspace-panel';
import { InspectorPanel } from '@/components/layout/inspector-panel';

export function AppShell({ className }: { className?: string }) {
  return (
    <div className={cn('grid h-screen grid-cols-[260px_1fr_320px]', className)}>
      <nav className="h-full border-r border-sidebar-border bg-sidebar" aria-label="Main navigation">
        <SidebarNav />
      </nav>
      <main className="h-full overflow-auto">
        <WorkspacePanel />
      </main>
      <aside className="h-full" aria-label="Inspector">
        <InspectorPanel />
      </aside>
    </div>
  );
}
