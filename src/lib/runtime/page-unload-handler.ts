/**
 * Registers a `pagehide` listener that persists interrupted status
 * for all active runs before the page is torn down.
 *
 * This is a last-ditch effort to write state so that the recovery
 * service can find interrupted runs on the next page load.
 */

import type { RunRuntimeManager } from './run-runtime-manager';
import type { AgentRunRepository } from '@/lib/db/repositories/interfaces';
import type { IsoDateString, UUIDv7 } from '@/types';

const TERMINAL_STATUSES = new Set(['completed', 'failed', 'interrupted', 'cancelled']);

export interface PageUnloadHandler {
  install(): void;
  uninstall(): void;
}

export interface PageUnloadHandlerDeps {
  readonly runManager: RunRuntimeManager;
  readonly runRepo: AgentRunRepository;
  readonly tsGen: () => IsoDateString;
}

export function createPageUnloadHandler(deps: PageUnloadHandlerDeps): PageUnloadHandler {
  let handler: (() => void) | null = null;

  function onPageHide(): void {
    const activeRuns = deps.runManager.getAllActiveRuns();
    const now = deps.tsGen();

    for (const handle of activeRuns) {
      if (TERMINAL_STATUSES.has(handle.status)) continue;
      if (handle.runId === ('' as UUIDv7)) continue;

      // Abort the run
      handle.abortController.abort();

      // Persist interrupted status (best-effort, async but queued before teardown)
      deps.runRepo.get(handle.runId).then(run => {
        if (run && !TERMINAL_STATUSES.has(run.status)) {
          return deps.runRepo.put({
            ...run,
            status: 'interrupted',
            error: 'Run interrupted by page unload',
            completedAt: now,
          });
        }
      }).catch(() => {});
    }
  }

  return {
    install(): void {
      if (typeof globalThis.addEventListener === 'function') {
        handler = onPageHide;
        globalThis.addEventListener('pagehide', handler);
      }
    },

    uninstall(): void {
      if (handler && typeof globalThis.removeEventListener === 'function') {
        globalThis.removeEventListener('pagehide', handler);
        handler = null;
      }
    },
  };
}
