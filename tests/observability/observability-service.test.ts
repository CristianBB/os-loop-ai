import { describe, it, expect, beforeEach } from 'vitest';
import type { UUIDv7, IsoDateString } from '@/types';
import {
  getRunHistory,
  getRunDetail,
  getStepDetail,
  getRunEvents,
} from '@/lib/observability/observability-service';
import type { ObservabilityServiceDeps } from '@/lib/observability/observability-service';
import {
  StubAgentRunRepository,
  StubAgentRunStepRepository,
  StubRuntimeEventLogRepository,
  makeAgentRun,
  makeAgentRunStep,
  makeEventLogRecord,
  seedCompleteRun,
} from './observability-test-helpers';

describe('observability-service', () => {
  let deps: ObservabilityServiceDeps;
  let runRepo: StubAgentRunRepository;
  let stepRepo: StubAgentRunStepRepository;
  let eventLogRepo: StubRuntimeEventLogRepository;

  beforeEach(() => {
    runRepo = new StubAgentRunRepository();
    stepRepo = new StubAgentRunStepRepository();
    eventLogRepo = new StubRuntimeEventLogRepository();
    deps = { runRepo, runStepRepo: stepRepo, eventLogRepo };
  });

  // ─── getRunHistory ───

  describe('getRunHistory', () => {
    it('returns all runs sorted by startedAt descending', async () => {
      const run1 = makeAgentRun({ startedAt: '2025-01-15T08:00:00.000Z' as IsoDateString });
      const run2 = makeAgentRun({ startedAt: '2025-01-15T10:00:00.000Z' as IsoDateString });
      const run3 = makeAgentRun({ startedAt: '2025-01-15T09:00:00.000Z' as IsoDateString });
      await runRepo.put(run1);
      await runRepo.put(run2);
      await runRepo.put(run3);

      const history = await getRunHistory(deps);

      expect(history).toHaveLength(3);
      expect(history[0].run.id).toBe(run2.id);
      expect(history[1].run.id).toBe(run3.id);
      expect(history[2].run.id).toBe(run1.id);
    });

    it('filters by sessionId when provided', async () => {
      const sessionA = '01942e8f-8e3a-7000-8000-000000000501' as UUIDv7;
      const sessionB = '01942e8f-8e3a-7000-8000-000000000502' as UUIDv7;
      await runRepo.put(makeAgentRun({ sessionId: sessionA }));
      await runRepo.put(makeAgentRun({ sessionId: sessionB }));
      await runRepo.put(makeAgentRun({ sessionId: sessionA }));

      const history = await getRunHistory(deps, sessionA);

      expect(history).toHaveLength(2);
      history.forEach((entry) => expect(entry.run.sessionId).toBe(sessionA));
    });

    it('includes step count and event count per run', async () => {
      const runId = await seedCompleteRun({ runRepo, stepRepo, eventLogRepo });

      const history = await getRunHistory(deps);
      const entry = history.find((h) => h.run.id === runId);

      expect(entry).toBeDefined();
      expect(entry!.stepCount).toBe(3);
      expect(entry!.eventCount).toBe(10);
    });
  });

  // ─── getRunDetail ───

  describe('getRunDetail', () => {
    it('returns run with steps sorted by stepNumber', async () => {
      const runId = await seedCompleteRun({ runRepo, stepRepo, eventLogRepo });

      const detail = await getRunDetail(deps, runId);

      expect(detail).not.toBeNull();
      expect(detail!.run.id).toBe(runId);
      expect(detail!.steps).toHaveLength(3);
      expect(detail!.steps[0].stepNumber).toBe(1);
      expect(detail!.steps[1].stepNumber).toBe(2);
      expect(detail!.steps[2].stepNumber).toBe(3);
      expect(detail!.eventCount).toBe(10);
    });

    it('returns null for unknown runId', async () => {
      const detail = await getRunDetail(deps, '01942e8f-8e3a-7000-8000-999999999999' as UUIDv7);
      expect(detail).toBeNull();
    });
  });

  // ─── getStepDetail ───

  describe('getStepDetail', () => {
    it('returns step with related events in the step time window', async () => {
      const runId = await seedCompleteRun({ runRepo, stepRepo, eventLogRepo });

      // Step 1 runs from 10:30:05 to 10:30:15 — should include tool.started and tool.completed
      const detail = await getStepDetail(deps, runId, 1);

      expect(detail).not.toBeNull();
      expect(detail!.step.stepNumber).toBe(1);
      expect(detail!.step.toolName).toBe('web_search');
      expect(detail!.relatedEvents.length).toBeGreaterThanOrEqual(2);
      expect(detail!.relatedEvents.some((e) => e.type === 'tool.started')).toBe(true);
      expect(detail!.relatedEvents.some((e) => e.type === 'tool.completed')).toBe(true);
    });

    it('returns null for unknown step number', async () => {
      const runId = await seedCompleteRun({ runRepo, stepRepo, eventLogRepo });
      const detail = await getStepDetail(deps, runId, 99);
      expect(detail).toBeNull();
    });
  });

  // ─── getRunEvents ───

  describe('getRunEvents', () => {
    it('returns events sorted by timestamp ascending', async () => {
      const runId = await seedCompleteRun({ runRepo, stepRepo, eventLogRepo });

      const events = await getRunEvents(deps, runId);

      expect(events).toHaveLength(10);
      for (let i = 1; i < events.length; i++) {
        expect(events[i].timestamp >= events[i - 1].timestamp).toBe(true);
      }
    });

    it('returns empty array for run with no events', async () => {
      const run = makeAgentRun();
      await runRepo.put(run);

      const events = await getRunEvents(deps, run.id);
      expect(events).toEqual([]);
    });
  });
});
