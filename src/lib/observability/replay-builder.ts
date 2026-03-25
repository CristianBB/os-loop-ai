import type { RuntimeEvent, RuntimeEventLogRecord, RuntimeEventType, UUIDv7, IsoDateString } from '@/types';

export interface ReplayTimeline {
  runId: UUIDv7;
  events: RuntimeEvent[];
  totalDuration: number;
  eventCount: number;
}

export function buildReplayTimeline(
  eventLogs: RuntimeEventLogRecord[],
  runId: UUIDv7,
): ReplayTimeline {
  if (eventLogs.length === 0) {
    return { runId, events: [], totalDuration: 0, eventCount: 0 };
  }

  const sorted = [...eventLogs].sort((a, b) => a.timestamp.localeCompare(b.timestamp));

  const events: RuntimeEvent[] = sorted.map((log) => ({
    eventId: log.eventId,
    runId: log.runId,
    timestamp: log.timestamp as IsoDateString,
    type: log.type as RuntimeEventType,
    payload: log.payload,
  }) as RuntimeEvent);

  const firstTs = new Date(sorted[0].timestamp).getTime();
  const lastTs = new Date(sorted[sorted.length - 1].timestamp).getTime();
  const totalDuration = lastTs - firstTs;

  return { runId, events, totalDuration, eventCount: events.length };
}
