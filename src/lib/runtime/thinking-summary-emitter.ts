import type { UUIDv7, IsoDateString } from '@/types';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';

const MAX_SUMMARY_LENGTH = 200;

export interface ThinkingSummaryEmitterDeps {
  eventBus: RuntimeEventBus;
  runId: UUIDv7;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
  sensitivePatterns?: string[];
}

export interface ThinkingSummaryEmitter {
  emitThinkingStarted(): void;
  emitThinkingUpdate(summary: string): void;
  emitThinkingCompleted(): void;
}

function sanitizeSummary(raw: string, sensitivePatterns: string[]): string {
  for (const pattern of sensitivePatterns) {
    if (raw.includes(pattern)) {
      return '[internal reasoning]';
    }
  }
  if (raw.length > MAX_SUMMARY_LENGTH) {
    return raw.slice(0, MAX_SUMMARY_LENGTH);
  }
  return raw;
}

export function createThinkingSummaryEmitter(
  deps: ThinkingSummaryEmitterDeps,
): ThinkingSummaryEmitter {
  const { eventBus, runId, idGen, tsGen, sensitivePatterns = [] } = deps;

  return {
    emitThinkingStarted() {
      eventBus.emit({
        eventId: idGen(),
        runId,
        timestamp: tsGen(),
        type: 'thinking.started',
        payload: {},
      });
    },

    emitThinkingUpdate(summary: string) {
      const safeSummary = sanitizeSummary(summary, sensitivePatterns);
      eventBus.emit({
        eventId: idGen(),
        runId,
        timestamp: tsGen(),
        type: 'thinking.updated',
        payload: { summary: safeSummary },
      });
    },

    emitThinkingCompleted() {
      eventBus.emit({
        eventId: idGen(),
        runId,
        timestamp: tsGen(),
        type: 'thinking.completed',
        payload: {},
      });
    },
  };
}
