import type { McpServerResourceDefinition } from '../core/mcp-server-types';
import type { RunRuntimeManager, ActiveRunHandle } from '@/lib/runtime/run-runtime-manager';

export interface ActiveRunsResourceDeps {
  runManager: Pick<RunRuntimeManager, 'getAllActiveRuns'>;
}

function safeProjection(handle: ActiveRunHandle): { runId: string; sessionId: string; status: string } {
  return {
    runId: handle.runId,
    sessionId: handle.sessionId,
    status: handle.status,
  };
}

export function createActiveRunsResource(deps: ActiveRunsResourceDeps): McpServerResourceDefinition {
  return {
    uri: 'runs://active',
    name: 'Active Runs',
    description: 'Currently active agent runs in OS Loop AI',
    mimeType: 'application/json',
    async handler() {
      const allRuns = deps.runManager.getAllActiveRuns();
      const projected = allRuns.map(safeProjection);

      return {
        contents: [{
          uri: 'runs://active',
          mimeType: 'application/json',
          text: JSON.stringify(projected),
        }],
      };
    },
  };
}
