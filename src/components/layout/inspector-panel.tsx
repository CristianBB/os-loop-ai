'use client';

import { cn } from '@/lib/ui/cn';
import { ActivityPanel } from '@/components/chat/activity-panel';

export function InspectorPanel({ className }: { className?: string }) {
  return (
    <div className={cn('flex h-full flex-col border-l border-border', className)}>
      <ActivityPanel />
    </div>
  );
}
