import { describe, it, expect } from 'vitest';
import type { UUIDv7, IsoDateString } from '@/types';
import { buildReplayTimeline } from '@/lib/observability/replay-builder';
import { makeEventLogRecord } from './observability-test-helpers';

const RUN_ID = '01942e8f-8e3a-7000-8000-000000000201' as UUIDv7;

describe('replay-builder', () => {
  describe('buildReplayTimeline', () => {
    it('orders events by timestamp', () => {
      const logs = [
        makeEventLogRecord({ type: 'run.completed', timestamp: '2025-01-15T10:31:00.000Z' as IsoDateString, runId: RUN_ID }),
        makeEventLogRecord({ type: 'run.created', timestamp: '2025-01-15T10:30:00.000Z' as IsoDateString, runId: RUN_ID }),
        makeEventLogRecord({ type: 'thinking.started', timestamp: '2025-01-15T10:30:30.000Z' as IsoDateString, runId: RUN_ID }),
      ];

      const timeline = buildReplayTimeline(logs, RUN_ID);

      expect(timeline.events).toHaveLength(3);
      expect(timeline.events[0].type).toBe('run.created');
      expect(timeline.events[1].type).toBe('thinking.started');
      expect(timeline.events[2].type).toBe('run.completed');
    });

    it('computes totalDuration from first to last event', () => {
      const logs = [
        makeEventLogRecord({ type: 'run.created', timestamp: '2025-01-15T10:30:00.000Z' as IsoDateString, runId: RUN_ID }),
        makeEventLogRecord({ type: 'run.completed', timestamp: '2025-01-15T10:31:00.000Z' as IsoDateString, runId: RUN_ID }),
      ];

      const timeline = buildReplayTimeline(logs, RUN_ID);

      expect(timeline.totalDuration).toBe(60000); // 1 minute in ms
    });

    it('reconstructs RuntimeEvent envelope from log records', () => {
      const eventId = '01942e8f-8e3a-7000-8000-000000000999' as UUIDv7;
      const logs = [
        makeEventLogRecord({
          eventId,
          runId: RUN_ID,
          type: 'tool.started',
          timestamp: '2025-01-15T10:30:05.000Z' as IsoDateString,
          payload: { toolId: 'web_search', toolName: 'Web Search', args: { query: 'test' } },
        }),
      ];

      const timeline = buildReplayTimeline(logs, RUN_ID);

      expect(timeline.events).toHaveLength(1);
      const event = timeline.events[0];
      expect(event.eventId).toBe(eventId);
      expect(event.runId).toBe(RUN_ID);
      expect(event.type).toBe('tool.started');
      expect(event.timestamp).toBe('2025-01-15T10:30:05.000Z');
      expect(event.payload).toEqual({ toolId: 'web_search', toolName: 'Web Search', args: { query: 'test' } });
    });

    it('handles empty event list', () => {
      const timeline = buildReplayTimeline([], RUN_ID);

      expect(timeline.events).toEqual([]);
      expect(timeline.totalDuration).toBe(0);
      expect(timeline.eventCount).toBe(0);
      expect(timeline.runId).toBe(RUN_ID);
    });

    it('handles failed runs with run.failed event', () => {
      const logs = [
        makeEventLogRecord({
          runId: RUN_ID,
          type: 'run.created',
          timestamp: '2025-01-15T10:30:00.000Z' as IsoDateString,
          payload: { sessionId: 'sess-1', trigger: 'user_message' },
        }),
        makeEventLogRecord({
          runId: RUN_ID,
          type: 'run.failed',
          timestamp: '2025-01-15T10:30:10.000Z' as IsoDateString,
          payload: { error: 'LLM timeout', recoverable: true, partialResults: false },
        }),
      ];

      const timeline = buildReplayTimeline(logs, RUN_ID);

      expect(timeline.events).toHaveLength(2);
      expect(timeline.events[1].type).toBe('run.failed');
      expect(timeline.totalDuration).toBe(10000);
    });
  });
});
