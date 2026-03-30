/**
 * Recovers orphaned WorkspaceRun records after a page reload.
 *
 * This complements the AgentRun recovery in recovery-service.ts
 * by handling WorkspaceRun records stuck in active states.
 *
 * See also: recovery-service.ts for AgentRun equivalent,
 * run-resume-service.ts for approval-based run resumption.
 */

import type { IsoDateString } from '@/types';
import type {
  WorkspaceRunRepository,
  UserInputRequestRepository,
  WorkspaceRunCheckpointRepository,
} from '@/lib/db/repositories/interfaces';
import type { WorkspaceRunLifecycleService } from './workspace-run-lifecycle.service';
import { isTerminalStatus } from './workspace-run-state-machine';

const INPUT_EXPIRY_MS = 24 * 60 * 60 * 1000; // 24 hours

export interface WorkspaceRunRecoverySummary {
  inspectedRuns: number;
  markedRecovering: string[];
  expiredInputs: string[];
  skippedPaused: string[];
}

export interface WorkspaceRunRecoveryDeps {
  readonly runRepo: WorkspaceRunRepository;
  readonly inputRepo: UserInputRequestRepository;
  readonly checkpointRepo: WorkspaceRunCheckpointRepository;
  readonly lifecycle: WorkspaceRunLifecycleService;
  readonly now: () => IsoDateString;
}

export async function recoverOrphanedWorkspaceRuns(
  deps: WorkspaceRunRecoveryDeps,
): Promise<WorkspaceRunRecoverySummary> {
  const { runRepo, inputRepo, lifecycle, now } = deps;

  const summary: WorkspaceRunRecoverySummary = {
    inspectedRuns: 0,
    markedRecovering: [],
    expiredInputs: [],
    skippedPaused: [],
  };

  const allRuns = await runRepo.getAll();
  const activeRuns = allRuns.filter(r => !isTerminalStatus(r.status));
  summary.inspectedRuns = activeRuns.length;

  const currentTime = new Date(now()).getTime();

  for (const run of activeRuns) {
    switch (run.status) {
      case 'running':
      case 'waiting_bridge_job':
        // These were active when the page was closed — mark as recovering
        await lifecycle.markRecoverable(run.id, { dirty: true });
        summary.markedRecovering.push(run.id);
        break;

      case 'waiting_user_input': {
        // Expire stale input requests
        const pendingInputs = await inputRepo.listPendingByRun(run.id);
        let allExpired = true;
        for (const input of pendingInputs) {
          const inputAge = currentTime - new Date(input.createdAt).getTime();
          if (inputAge > INPUT_EXPIRY_MS) {
            await lifecycle.expireUserInput(input.id);
            summary.expiredInputs.push(input.id);
          } else {
            allExpired = false;
          }
        }
        if (pendingInputs.length === 0 || allExpired) {
          await lifecycle.markRecoverable(run.id, { dirty: true });
          summary.markedRecovering.push(run.id);
        }
        break;
      }

      case 'waiting_approval': {
        // Stale approvals (older than 24h) get marked recoverable
        const approvalAge = currentTime - new Date(run.updatedAt).getTime();
        if (approvalAge > INPUT_EXPIRY_MS) {
          await lifecycle.markRecoverable(run.id, { dirty: true });
          summary.markedRecovering.push(run.id);
        }
        break;
      }

      case 'paused':
        // Paused runs are user-initiated — leave as-is
        summary.skippedPaused.push(run.id);
        break;

      case 'queued':
        // Queued runs never started — mark as recovering (not dirty)
        await lifecycle.markRecoverable(run.id, { dirty: false });
        summary.markedRecovering.push(run.id);
        break;

      case 'recovering':
        // Already recovering — skip
        break;
    }
  }

  return summary;
}
