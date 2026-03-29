import type { IsoDateString, UUIDv7 } from '@/types';
import type {
  WorkspaceRunRepository,
  BridgeJobRefRepository,
  UserInputRequestRepository,
  WorkspaceRunCheckpointRepository,
} from '@/lib/db/repositories/interfaces';
import type { WorkspaceRunLifecycleService } from './workspace-run-lifecycle.service';
import type { BridgeJobDetail, BridgeJobListResponse } from '@/lib/bridge/contracts/jobs';
import { isTerminalStatus } from './workspace-run-state-machine';

const INPUT_EXPIRY_MS = 24 * 60 * 60 * 1000; // 24 hours
const STALE_RUN_MS = 30 * 60 * 1000; // 30 minutes

const BRIDGE_STATUS_TERMINAL = new Set(['completed', 'failed', 'terminated']);
const BRIDGE_STATUS_ACTIVE = new Set(['queued', 'running']);

export interface BridgeJobClient {
  getJob(jobId: string): Promise<BridgeJobDetail | null>;
  listJobs?(): Promise<BridgeJobListResponse>;
}

export interface ReconcileDeps {
  readonly runRepo: WorkspaceRunRepository;
  readonly bridgeJobRepo: BridgeJobRefRepository;
  readonly inputRepo: UserInputRequestRepository;
  readonly checkpointRepo: WorkspaceRunCheckpointRepository;
  readonly lifecycle: WorkspaceRunLifecycleService;
  readonly bridgeClient: BridgeJobClient | null;
  readonly now: () => IsoDateString;
}

export interface ReconcileResult {
  inspectedRuns: number;
  recoveredRuns: string[];
  markedRecoverable: string[];
  markedFailed: string[];
  updatedBridgeJobs: string[];
  expiredInputs: string[];
}

export interface WorkspaceRunReconciler {
  reconcile(workspaceId?: UUIDv7): Promise<ReconcileResult>;
}

function mapBridgeStatusToLocal(bridgeStatus: string): 'completed' | 'failed' | 'terminated' | 'recovering' | 'unknown' {
  switch (bridgeStatus) {
    case 'completed': return 'completed';
    case 'failed': return 'failed';
    case 'terminated': return 'terminated';
    case 'recovering': return 'recovering';
    default: return 'unknown';
  }
}

export function createWorkspaceRunReconciler(deps: ReconcileDeps): WorkspaceRunReconciler {
  const { runRepo, bridgeJobRepo, inputRepo, checkpointRepo, lifecycle, bridgeClient, now } = deps;

  return {
    async reconcile(workspaceId?) {
      const result: ReconcileResult = {
        inspectedRuns: 0,
        recoveredRuns: [],
        markedRecoverable: [],
        markedFailed: [],
        updatedBridgeJobs: [],
        expiredInputs: [],
      };

      // Load all non-terminal runs
      let allRuns = await runRepo.getAll();
      allRuns = allRuns.filter(r => !isTerminalStatus(r.status));

      if (workspaceId) {
        allRuns = allRuns.filter(r => r.workspaceId === workspaceId);
      }

      result.inspectedRuns = allRuns.length;

      // Bulk-fetch bridge jobs if the client supports it
      let bridgeJobMap: Map<string, BridgeJobDetail> | null = null;
      if (bridgeClient?.listJobs) {
        try {
          const listing = await bridgeClient.listJobs();
          bridgeJobMap = new Map(listing.jobs.map(j => [j.jobId, j as BridgeJobDetail]));
        } catch {
          // Fall through to per-job queries
        }
      }

      for (const run of allRuns) {
        let needsRecovery = false;

        // --- Bridge job reconciliation ---
        const bridgeRefs = await bridgeJobRepo.listActiveByRun(run.id);

        if (bridgeRefs.length > 0) {
          if (!bridgeClient) {
            // Bridge unavailable — can't verify jobs
            needsRecovery = true;
          } else {
            for (const ref of bridgeRefs) {
              try {
                let bridgeJob: BridgeJobDetail | null | undefined;

                if (bridgeJobMap) {
                  // Use bulk-fetched data
                  bridgeJob = bridgeJobMap.get(ref.bridgeRunId) ?? null;
                } else {
                  bridgeJob = await bridgeClient.getJob(ref.bridgeRunId);
                }

                if (!bridgeJob) {
                  // 404 — job not found on bridge
                  await lifecycle.updateBridgeJobStatus(ref.id, 'unknown');
                  result.updatedBridgeJobs.push(ref.id);
                  needsRecovery = true;
                } else if (BRIDGE_STATUS_TERMINAL.has(bridgeJob.status)) {
                  const localStatus = mapBridgeStatusToLocal(bridgeJob.status);
                  await lifecycle.updateBridgeJobStatus(ref.id, localStatus);
                  result.updatedBridgeJobs.push(ref.id);

                  // Failed terminal jobs may indicate dirty state
                  if (localStatus === 'failed' || localStatus === 'terminated') {
                    const hint = bridgeJob.recoveryHint;
                    // spawn_failure means nothing actually ran — state is clean
                    if (hint !== 'spawn_failure') {
                      needsRecovery = true;
                    }
                  }
                } else if (BRIDGE_STATUS_ACTIVE.has(bridgeJob.status)) {
                  // Queued or Running — job is still active on bridge, not an error
                  // Do not mark as needing recovery
                }
              } catch {
                // Network error — can't verify
                needsRecovery = true;
              }
            }
          }
        }

        // --- User input reconciliation ---
        if (run.status === 'waiting_user_input') {
          const pendingInputs = await inputRepo.listPendingByRun(run.id);
          const currentTime = new Date(now()).getTime();

          let allExpired = true;
          for (const input of pendingInputs) {
            const inputAge = currentTime - new Date(input.createdAt).getTime();
            if (inputAge > INPUT_EXPIRY_MS) {
              await lifecycle.expireUserInput(input.id);
              result.expiredInputs.push(input.id);
            } else {
              allExpired = false;
            }
          }

          if (pendingInputs.length === 0 || allExpired) {
            needsRecovery = true;
          }
        }

        // --- Approval reconciliation ---
        if (run.status === 'waiting_approval') {
          const approvalAge = new Date(now()).getTime() - new Date(run.updatedAt).getTime();
          if (approvalAge > INPUT_EXPIRY_MS) {
            needsRecovery = true;
          }
        }

        // --- Stale run detection ---
        if (run.status === 'running' && bridgeRefs.length === 0) {
          const runAge = new Date(now()).getTime() - new Date(run.updatedAt).getTime();
          if (runAge > STALE_RUN_MS) {
            needsRecovery = true;
          }
        }

        // --- Apply recovery if needed ---
        const wasAlreadyRecovering = run.status === 'recovering';
        if (needsRecovery && !wasAlreadyRecovering) {
          await lifecycle.markRecoverable(run.id, { dirty: true });
          result.markedRecoverable.push(run.id);
        }

        // --- Recovery classification ---
        // Only classify runs that were already recovering before this pass.
        // Newly marked recoverable runs get a chance to be resumed before being failed.
        if (wasAlreadyRecovering) {
          const latestCheckpoint = await checkpointRepo.getLatestByRun(run.id);
          if (!latestCheckpoint) {
            await lifecycle.markFailed(run.id, 'No checkpoint available for recovery');
            result.markedFailed.push(run.id);
          }
        }
      }

      return result;
    },
  };
}
