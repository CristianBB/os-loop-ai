'use client';

import { useObservabilityStore, useObservabilityStoreApi } from '@/stores/observability-store-context';
import { ActivityTimeline } from './activity-timeline';
import { cn } from '@/lib/ui/cn';
import type { RuntimeEvent, RuntimeEventType, IsoDateString, UUIDv7 } from '@/types';

function formatDuration(startedAt: string, completedAt: string): string {
  const ms = new Date(completedAt).getTime() - new Date(startedAt).getTime();
  if (ms < 1000) return `${ms}ms`;
  const seconds = Math.floor(ms / 1000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  return `${minutes}m ${seconds % 60}s`;
}

export function StepDetailView({ className }: { className?: string }) {
  const selectedStep = useObservabilityStore((s) => s.selectedStep);
  const storeApi = useObservabilityStoreApi();

  if (!selectedStep) return null;

  const { step, relatedEvents } = selectedStep;

  // Convert RuntimeEventLogRecord[] to RuntimeEvent[] for ActivityTimeline
  const events: RuntimeEvent[] = relatedEvents.map((log) => ({
    eventId: log.eventId,
    runId: log.runId,
    timestamp: log.timestamp as IsoDateString,
    type: log.type as RuntimeEventType,
    payload: log.payload,
  }) as RuntimeEvent);

  return (
    <div className={cn('flex flex-col', className)}>
      {/* Header */}
      <div className="border-b border-border px-4 py-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold">Step {step.stepNumber}</h2>
            <p className="text-xs text-muted-foreground">
              {step.toolName} &middot; {formatDuration(step.startedAt, step.completedAt)}
            </p>
          </div>
          <button
            onClick={() => storeApi.setState({ selectedStep: null })}
            className="rounded-md border border-border px-3 py-1.5 text-xs text-muted-foreground hover:bg-accent"
          >
            Back
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Tool Call */}
        <div>
          <h3 className="mb-1 text-xs font-semibold uppercase text-muted-foreground">Tool Call</h3>
          <div className="rounded-lg border border-border p-3 text-sm">
            <p className="font-medium">{step.toolName}</p>
            <pre className="mt-1 overflow-x-auto text-xs text-muted-foreground max-h-60 overflow-y-auto whitespace-pre-wrap break-words">
              {JSON.stringify(step.args, null, 2)}
            </pre>
          </div>
        </div>

        {/* Result */}
        <div>
          <h3 className="mb-1 text-xs font-semibold uppercase text-muted-foreground">Result</h3>
          <div className="rounded-lg border border-border p-3 text-sm">
            {step.isError ? (
              <p className="text-destructive">Error: {step.result}</p>
            ) : (
              <pre className="overflow-x-auto text-xs text-muted-foreground max-h-60 overflow-y-auto whitespace-pre-wrap break-words">
                {tryFormatJson(step.result)}
              </pre>
            )}
          </div>
        </div>

        {/* Related Events */}
        {events.length > 0 && (
          <div>
            <h3 className="mb-1 text-xs font-semibold uppercase text-muted-foreground">
              Events ({events.length})
            </h3>
            <ActivityTimeline events={events} />
          </div>
        )}
      </div>
    </div>
  );
}

function tryFormatJson(text: string): string {
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text;
  }
}
