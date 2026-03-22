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
              {step.decision.type} &middot; {formatDuration(step.startedAt, step.completedAt)}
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
        {/* Decision */}
        <div>
          <h3 className="mb-1 text-xs font-semibold uppercase text-muted-foreground">Decision</h3>
          <div className="rounded-lg border border-border p-3 text-sm">
            <p className="font-medium">{step.decision.type}</p>
            {renderDecisionSummary(step.decision as unknown as Record<string, unknown> & { type: string })}
          </div>
        </div>

        {/* Result */}
        <div>
          <h3 className="mb-1 text-xs font-semibold uppercase text-muted-foreground">Result</h3>
          <div className="rounded-lg border border-border p-3 text-sm">
            <p className="font-medium">{step.result.type}</p>
            {renderResultSummary(step.result as unknown as Record<string, unknown> & { type: string })}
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

function renderDecisionSummary(decision: Record<string, unknown> & { type: string }) {
  switch (decision.type) {
    case 'respond':
      return <p className="mt-1 text-xs text-muted-foreground">Content: {truncate(String(decision.content ?? ''), 120)}</p>;
    case 'tool':
      return <p className="mt-1 text-xs text-muted-foreground">Tool: {String(decision.toolId ?? '')}</p>;
    case 'skill':
      return <p className="mt-1 text-xs text-muted-foreground">Skill: {String(decision.skillId ?? '')}</p>;
    case 'memory_write':
      return <p className="mt-1 text-xs text-muted-foreground">Category: {String(decision.category ?? '')}</p>;
    case 'marketplace_search':
      return <p className="mt-1 text-xs text-muted-foreground">Query: {String(decision.query ?? '')}</p>;
    case 'self_modify_document':
      return <p className="mt-1 text-xs text-muted-foreground">Document: {String(decision.documentType ?? '')}</p>;
    default:
      return null;
  }
}

function renderResultSummary(result: Record<string, unknown> & { type: string }) {
  if ('error' in result && result.error) {
    return <p className="mt-1 text-xs text-destructive">Error: {String(result.error)}</p>;
  }
  if ('duration' in result) {
    return <p className="mt-1 text-xs text-muted-foreground">Duration: {String(result.duration)}ms</p>;
  }
  return null;
}

function truncate(text: string, max: number): string {
  return text.length > max ? text.slice(0, max) + '...' : text;
}
