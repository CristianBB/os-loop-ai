'use client';

import { SidebarNav } from '@/components/layout/sidebar-nav';
import { SkillsLayout } from '@/components/skills/skills-layout';

export default function SkillsPage() {
  return (
    <div className="grid h-screen grid-cols-[260px_1fr]">
      <nav className="h-full border-r border-sidebar-border bg-sidebar" aria-label="Main navigation">
        <SidebarNav />
      </nav>
      <main className="h-full overflow-hidden">
        <SkillsLayout />
      </main>
    </div>
  );
}
