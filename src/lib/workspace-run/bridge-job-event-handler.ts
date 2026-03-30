/**
 * Listens to bridge.job events on the RuntimeEventBus and updates
 * BridgeJobRef records in real-time via the lifecycle service.
 *
 * This closes the gap where bridge job status changes were only
 * detected during explicit reconciliation passes.
 */

import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { WorkspaceRunLifecycleService } from './workspace-run-lifecycle.service';
import type { BridgeJobRefRepository } from '@/lib/db/repositories/interfaces';
import type { BridgeJobUpdatedPayload, BridgeJobUnrecoverablePayload } from '@/types';

export interface BridgeJobEventHandler {
  start(): void;
  stop(): void;
}

export interface BridgeJobEventHandlerDeps {
  readonly eventBus: RuntimeEventBus;
  readonly lifecycle: WorkspaceRunLifecycleService;
  readonly bridgeJobRepo: BridgeJobRefRepository;
}

function mapBridgeStatusForRef(status: string): string | null {
  switch (status) {
    case 'completed': return 'completed';
    case 'failed': return 'failed';
    case 'terminated': return 'terminated';
    case 'running': return 'running';
    case 'queued': return 'queued';
    case 'recovering': return 'recovering';
    default: return null;
  }
}

export function createBridgeJobEventHandler(deps: BridgeJobEventHandlerDeps): BridgeJobEventHandler {
  const unsubscribers: Array<() => void> = [];

  function start(): void {
    unsubscribers.push(
      deps.eventBus.subscribe('bridge.job.updated', async (event) => {
        const { jobId, status } = event.payload as BridgeJobUpdatedPayload;
        const ref = await deps.bridgeJobRepo.getByBridgeRunId(jobId);
        if (!ref) return;

        const localStatus = mapBridgeStatusForRef(status);
        if (localStatus) {
          await deps.lifecycle.updateBridgeJobStatus(ref.id, localStatus).catch(() => {});
        }
      }),
    );

    unsubscribers.push(
      deps.eventBus.subscribe('bridge.job.unrecoverable', async (event) => {
        const { jobId } = event.payload as BridgeJobUnrecoverablePayload;
        const ref = await deps.bridgeJobRepo.getByBridgeRunId(jobId);
        if (!ref) return;

        await deps.lifecycle.updateBridgeJobStatus(ref.id, 'failed').catch(() => {});
      }),
    );
  }

  function stop(): void {
    for (const unsub of unsubscribers) {
      unsub();
    }
    unsubscribers.length = 0;
  }

  return { start, stop };
}
