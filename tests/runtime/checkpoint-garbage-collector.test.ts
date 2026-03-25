import { describe, it, expect, beforeEach } from 'vitest';
import {
  createCheckpointGarbageCollector,
  STALE_INTERRUPTED_RETENTION_MS,
  type CheckpointGarbageCollector,
} from '@/lib/runtime/checkpoint-garbage-collector';
import { StubAgentRunRepository } from './runtime-test-helpers';
import type {
  UUIDv7,
  IsoDateString,
  AgentRun,
  RunCheckpoint,
  CheckpointPhase,
} from '@/types';
import type { RunCheckpointRepository } from '@/lib/db/repositories/interfaces';

// ─── Stub RunCheckpointRepository (same pattern as run-runtime-manager.test.ts) ───

class StubRunCheckpointRepository implements RunCheckpointRepository {
  private store = new Map<string, RunCheckpoint>();

  async get(id: string) { return this.store.get(id); }
  async getAll() { return [...this.store.values()]; }
  async put(entity: RunCheckpoint) { this.store.set(entity.id, entity); return entity.id; }
  async bulkPut(entities: RunCheckpoint[]) { return Promise.all(entities.map(e => this.put(e))); }
  async delete(id: string) { this.store.delete(id); }
  async count() { return this.store.size; }
  async clear() { this.store.clear(); }
  async getByRunId(runId: UUIDv7) { return [...this.store.values()].filter(c => c.runId === runId); }
  async getLatestByRunId(runId: UUIDv7) {
    const items = [...this.store.values()].filter(c => c.runId === runId).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return items.length > 0 ? items[items.length - 1] : undefined;
  }
  async getBySessionId(sessionId: UUIDv7) { return [...this.store.values()].filter(c => c.sessionId === sessionId); }
  async getByPhase(phase: CheckpointPhase) { return [...this.store.values()].filter(c => c.phase === phase); }
  async deleteByRunId(runId: UUIDv7) {
    for (const [k, v] of this.store) {
      if (v.runId === runId) this.store.delete(k);
    }
  }
}

// ─── Factories ───

let idCounter = 0;

function makeId(prefix = 'id'): UUIDv7 {
  return `${prefix}-${++idCounter}` as UUIDv7;
}

function makeAgentRun(overrides: Partial<AgentRun> = {}): AgentRun {
  return {
    id: makeId('run'),
    sessionId: makeId('session'),
    trigger: 'user_message',
    status: 'completed',
    startedAt: '2026-03-20T10:00:00.000Z' as IsoDateString,
    completedAt: '2026-03-20T10:05:00.000Z' as IsoDateString,
    toolCallsExecuted: 0,
    error: null,
    predecessorRunId: null,
    retriedFromRunId: null,
    ...overrides,
  };
}

function makeRunCheckpoint(overrides: Partial<RunCheckpoint> = {}): RunCheckpoint {
  return {
    id: makeId('cp'),
    runId: makeId('run'),
    sessionId: makeId('session'),
    phase: 'pre_llm_call' as CheckpointPhase,
    iteration: 1,
    lastUserMessageId: null,
    lastAssistantMessageId: null,
    pendingToolCalls: [],
    completedToolResults: [],
    completedToolCallIds: [],
    accumulatedRunMessages: [],
    systemPrompt: 'You are an agent.',
    activeObjective: 'Test objective',
    createdAt: '2026-03-20T10:01:00.000Z' as IsoDateString,
    ...overrides,
  };
}

// ─── Tests ───

describe('CheckpointGarbageCollector', () => {
  let runRepo: StubAgentRunRepository;
  let checkpointRepo: StubRunCheckpointRepository;
  let gc: CheckpointGarbageCollector;

  // "now" is 2026-03-25T12:00:00Z
  const NOW = '2026-03-25T12:00:00.000Z' as IsoDateString;
  // 25 hours ago — beyond 24h retention
  const STALE_TIME = new Date(new Date(NOW).getTime() - 25 * 60 * 60 * 1000).toISOString() as IsoDateString;
  // 2 hours ago — within 24h retention
  const FRESH_TIME = new Date(new Date(NOW).getTime() - 2 * 60 * 60 * 1000).toISOString() as IsoDateString;

  beforeEach(() => {
    idCounter = 0;
    runRepo = new StubAgentRunRepository();
    checkpointRepo = new StubRunCheckpointRepository();
    gc = createCheckpointGarbageCollector({
      runRepo,
      checkpointRepo,
      tsGen: () => NOW,
    });
  });

  describe('collectStaleCheckpoints', () => {
    it('deletes checkpoints for interrupted runs older than 24 hours', async () => {
      const run = makeAgentRun({ status: 'interrupted', completedAt: STALE_TIME });
      await runRepo.put(run);
      const cp1 = makeRunCheckpoint({ runId: run.id, sessionId: run.sessionId });
      const cp2 = makeRunCheckpoint({ runId: run.id, sessionId: run.sessionId });
      await checkpointRepo.put(cp1);
      await checkpointRepo.put(cp2);

      const result = await gc.collectStaleCheckpoints();

      expect(result.deletedCheckpointCount).toBe(2);
      expect(await checkpointRepo.getByRunId(run.id)).toHaveLength(0);
    });

    it('preserves checkpoints for interrupted runs younger than 24 hours', async () => {
      const run = makeAgentRun({ status: 'interrupted', completedAt: FRESH_TIME });
      await runRepo.put(run);
      const cp = makeRunCheckpoint({ runId: run.id, sessionId: run.sessionId });
      await checkpointRepo.put(cp);

      const result = await gc.collectStaleCheckpoints();

      expect(result.deletedCheckpointCount).toBe(0);
      expect(await checkpointRepo.getByRunId(run.id)).toHaveLength(1);
    });

    it('returns zero when no interrupted runs exist', async () => {
      const run = makeAgentRun({ status: 'completed' });
      await runRepo.put(run);

      const result = await gc.collectStaleCheckpoints();

      expect(result.deletedCheckpointCount).toBe(0);
    });

    it('returns zero when interrupted runs have no checkpoints', async () => {
      const run = makeAgentRun({ status: 'interrupted', completedAt: STALE_TIME });
      await runRepo.put(run);

      const result = await gc.collectStaleCheckpoints();

      expect(result.deletedCheckpointCount).toBe(0);
    });

    it('skips interrupted runs with null completedAt', async () => {
      const run = makeAgentRun({ status: 'interrupted', completedAt: null });
      await runRepo.put(run);
      const cp = makeRunCheckpoint({ runId: run.id, sessionId: run.sessionId });
      await checkpointRepo.put(cp);

      const result = await gc.collectStaleCheckpoints();

      expect(result.deletedCheckpointCount).toBe(0);
      expect(await checkpointRepo.getByRunId(run.id)).toHaveLength(1);
    });

    it('is idempotent — calling twice produces same result', async () => {
      const run = makeAgentRun({ status: 'interrupted', completedAt: STALE_TIME });
      await runRepo.put(run);
      const cp = makeRunCheckpoint({ runId: run.id, sessionId: run.sessionId });
      await checkpointRepo.put(cp);

      const first = await gc.collectStaleCheckpoints();
      const second = await gc.collectStaleCheckpoints();

      expect(first.deletedCheckpointCount).toBe(1);
      expect(second.deletedCheckpointCount).toBe(0);
    });

    it('reports accurate count across multiple stale runs', async () => {
      const run1 = makeAgentRun({ status: 'interrupted', completedAt: STALE_TIME });
      const run2 = makeAgentRun({ status: 'interrupted', completedAt: STALE_TIME });
      const freshRun = makeAgentRun({ status: 'interrupted', completedAt: FRESH_TIME });
      await runRepo.put(run1);
      await runRepo.put(run2);
      await runRepo.put(freshRun);

      await checkpointRepo.put(makeRunCheckpoint({ runId: run1.id, sessionId: run1.sessionId }));
      await checkpointRepo.put(makeRunCheckpoint({ runId: run1.id, sessionId: run1.sessionId }));
      await checkpointRepo.put(makeRunCheckpoint({ runId: run2.id, sessionId: run2.sessionId }));
      await checkpointRepo.put(makeRunCheckpoint({ runId: freshRun.id, sessionId: freshRun.sessionId }));

      const result = await gc.collectStaleCheckpoints();

      expect(result.deletedCheckpointCount).toBe(3);
      // Fresh run checkpoint preserved
      expect(await checkpointRepo.getByRunId(freshRun.id)).toHaveLength(1);
    });

    it('returns correct staleCutoffTimestamp', async () => {
      const result = await gc.collectStaleCheckpoints();

      const expectedCutoff = new Date(new Date(NOW).getTime() - STALE_INTERRUPTED_RETENTION_MS).toISOString();
      expect(result.staleCutoffTimestamp).toBe(expectedCutoff);
    });
  });

  describe('collectDismissedRun', () => {
    it('deletes all checkpoints for the specified run', async () => {
      const runId = makeId('run') as UUIDv7;
      const cp1 = makeRunCheckpoint({ runId });
      const cp2 = makeRunCheckpoint({ runId });
      await checkpointRepo.put(cp1);
      await checkpointRepo.put(cp2);

      await gc.collectDismissedRun(runId);

      expect(await checkpointRepo.getByRunId(runId)).toHaveLength(0);
    });

    it('is a no-op when run has no checkpoints', async () => {
      const runId = makeId('run') as UUIDv7;

      // Should not throw
      await gc.collectDismissedRun(runId);

      expect(await checkpointRepo.count()).toBe(0);
    });

    it('does not affect checkpoints of other runs', async () => {
      const targetRunId = makeId('run') as UUIDv7;
      const otherRunId = makeId('run') as UUIDv7;
      await checkpointRepo.put(makeRunCheckpoint({ runId: targetRunId }));
      await checkpointRepo.put(makeRunCheckpoint({ runId: otherRunId }));

      await gc.collectDismissedRun(targetRunId);

      expect(await checkpointRepo.getByRunId(targetRunId)).toHaveLength(0);
      expect(await checkpointRepo.getByRunId(otherRunId)).toHaveLength(1);
    });
  });

  describe('integration safety', () => {
    it('freshly-interrupted runs are not deleted by stale GC', async () => {
      // Simulate a run interrupted just now (within the current recovery scan)
      const run = makeAgentRun({ status: 'interrupted', completedAt: NOW });
      await runRepo.put(run);
      const cp = makeRunCheckpoint({ runId: run.id, sessionId: run.sessionId });
      await checkpointRepo.put(cp);

      const result = await gc.collectStaleCheckpoints();

      expect(result.deletedCheckpointCount).toBe(0);
      expect(await checkpointRepo.getByRunId(run.id)).toHaveLength(1);
    });

    it('retry-created new runs do not cause old interrupted run checkpoint deletion', async () => {
      // Old interrupted run with checkpoint
      const oldRun = makeAgentRun({ status: 'interrupted', completedAt: FRESH_TIME });
      await runRepo.put(oldRun);
      const oldCp = makeRunCheckpoint({ runId: oldRun.id, sessionId: oldRun.sessionId });
      await checkpointRepo.put(oldCp);

      // New retry run (completed) — its checkpoints were already cleaned by run-runtime-manager
      const retryRun = makeAgentRun({
        status: 'completed',
        sessionId: oldRun.sessionId,
        completedAt: NOW,
      });
      await runRepo.put(retryRun);

      const result = await gc.collectStaleCheckpoints();

      // Old interrupted run is within 24h, should be preserved
      expect(result.deletedCheckpointCount).toBe(0);
      expect(await checkpointRepo.getByRunId(oldRun.id)).toHaveLength(1);
    });
  });
});
