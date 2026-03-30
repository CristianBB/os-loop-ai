'use client';

import type { RuntimeEvent } from '@/types';
import { RuntimeActivityCard } from '@/components/chat/runtime-activity-card';
import { cn } from '@/lib/ui/cn';

function formatTime(isoString: string): string {
  const d = new Date(isoString);
  return d.toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export function ActivityTimeline({
  events,
  className,
}: {
  events: RuntimeEvent[];
  className?: string;
}) {
  if (events.length === 0) {
    return (
      <div className={cn('flex items-center justify-center p-8 text-sm text-muted-foreground', className)}>
        No events to display
      </div>
    );
  }

  return (
    <div className={cn('space-y-2', className)}>
      {events.map((event, idx) => (
        <div key={event.eventId ?? idx} data-testid="timeline-event">
          <div className="mb-1 text-xs text-muted-foreground">
            {formatTime(event.timestamp)}
          </div>
          <RuntimeActivityCard event={event} />
        </div>
      ))}
    </div>
  );
}
