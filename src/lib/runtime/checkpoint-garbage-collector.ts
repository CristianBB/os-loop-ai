import type { UUIDv7, IsoDateString } from '@/types';
import type { AgentRunRepository, RunCheckpointRepository } from '@/lib/db/repositories/interfaces';

// ─── Retention constant ───

/** How long to keep checkpoints for interrupted runs before they become stale (ms). */
export const STALE_INTERRUPTED_RETENTION_MS = 24 * 60 * 60 * 1000; // 24 hours

// ─── Public types ───

export interface CheckpointGcResult {
  deletedCheckpointCount: number;
  staleCutoffTimestamp: IsoDateString;
}

export interface CheckpointGarbageCollectorDeps {
  runRepo: AgentRunRepository;
  checkpointRepo: RunCheckpointRepository;
  tsGen: () => IsoDateString;
}

export interface CheckpointGarbageCollector {
  /**
   * Delete checkpoints for interrupted runs whose completedAt is older than the
   * retention window. Safe to call at any time; idempotent.
   */
  collectStaleCheckpoints(): Promise<CheckpointGcResult>;

  /**
   * Delete checkpoints for a specific run that the user has dismissed from the
   * recovery UI.
   */
  collectDismissedRun(runId: UUIDv7): Promise<void>;
}

// ─── Implementation ───

export function createCheckpointGarbageCollector(
  deps: CheckpointGarbageCollectorDeps,
): CheckpointGarbageCollector {
  const { runRepo, checkpointRepo, tsGen } = deps;

  return {
    async collectStaleCheckpoints(): Promise<CheckpointGcResult> {
      const now = new Date(tsGen());
      const cutoff = new Date(now.getTime() - STALE_INTERRUPTED_RETENTION_MS).toISOString() as IsoDateString;

      const interruptedRuns = await runRepo.getByStatus('interrupted');

      let deletedCount = 0;
      for (const run of interruptedRuns) {
        if (!run.completedAt || run.completedAt >= cutoff) continue;

        const checkpoints = await checkpointRepo.getByRunId(run.id);
        if (checkpoints.length > 0) {
          await checkpointRepo.deleteByRunId(run.id);
          deletedCount += checkpoints.length;
        }
      }

      return {
        deletedCheckpointCount: deletedCount,
        staleCutoffTimestamp: cutoff,
      };
    },

    async collectDismissedRun(runId: UUIDv7): Promise<void> {
      await checkpointRepo.deleteByRunId(runId);
    },
  };
}
