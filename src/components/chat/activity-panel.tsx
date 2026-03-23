'use client';

import { cn } from '@/lib/ui/cn';
import { useChatStore } from '@/stores/chat-store-context';
import { RuntimeActivityCard } from './runtime-activity-card';

export function ActivityPanel({ className }: { className?: string }) {
  const runStatus = useChatStore((s) => s.runStatus);
  const activeEvents = useChatStore((s) => s.activeEvents);
  const runError = useChatStore((s) => s.runError);

  return (
    <div className={cn('flex min-h-0 h-full flex-col', className)}>
      <div className="flex h-14 items-center border-b border-border px-4">
        <h2 className="text-sm font-medium text-muted-foreground">Activity</h2>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {runStatus === 'idle' && activeEvents.length === 0 && (
          <div className="flex flex-1 items-center justify-center p-4">
            <p className="text-sm text-muted-foreground">No active run</p>
          </div>
        )}
        {runStatus === 'failed' && runError && (
          <div className="mb-3 rounded-lg border border-destructive/50 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {runError}
          </div>
        )}
        <div className="space-y-2">
          {activeEvents.map((event) => (
            <RuntimeActivityCard key={event.eventId} event={event} />
          ))}
        </div>
        {runStatus === 'completed' && activeEvents.length > 0 && (
          <div className="mt-3 text-center text-xs text-muted-foreground">
            Run completed
          </div>
        )}
      </div>
    </div>
  );
}
