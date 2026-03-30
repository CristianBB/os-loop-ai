'use client';

import { useObservabilityStore } from '@/stores/observability-store-context';
import { ActivityTimeline } from './activity-timeline';
import { ReplayControls } from './replay-controls';
import { cn } from '@/lib/ui/cn';

export function ReplayViewer({ className }: { className?: string }) {
  const replayTimeline = useObservabilityStore((s) => s.replayTimeline);
  const replayPosition = useObservabilityStore((s) => s.replayPosition);

  if (!replayTimeline) return null;

  const visibleEvents = replayTimeline.events.slice(0, replayPosition + 1);

  return (
    <div className={cn('flex flex-col', className)}>
      <div className="flex items-center gap-2 border-b border-border px-4 py-2">
        <span className="inline-block h-2 w-2 rounded-full bg-amber-500" />
        <span className="text-sm font-medium text-amber-600 dark:text-amber-400">
          Viewing History
        </span>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        <ActivityTimeline events={visibleEvents} />
      </div>

      <ReplayControls />
    </div>
  );
}
