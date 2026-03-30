import type { McpServerToolDefinition } from '../core/mcp-server-types';
import type { RunRuntimeManager, ActiveRunHandle } from '@/lib/runtime/run-runtime-manager';
import type { UUIDv7 } from '@/types';

export interface GetRunStatusToolDeps {
  runManager: Pick<RunRuntimeManager, 'getAllActiveRuns' | 'getActiveRunById'>;
}

function safeProjection(handle: ActiveRunHandle): { runId: string; sessionId: string; status: string } {
  return {
    runId: handle.runId,
    sessionId: handle.sessionId,
    status: handle.status,
  };
}

export function createGetRunStatusTool(deps: GetRunStatusToolDeps): McpServerToolDefinition {
  return {
    name: 'osloop.get_run_status',
    description:
      'Get the status of active OS Loop AI agent runs. Provide a runId for a specific run, or omit to list all active runs.',
    inputSchema: {
      type: 'object',
      properties: {
        runId: {
          type: 'string',
          description: 'Optional run ID to query a specific run',
        },
      },
      additionalProperties: false,
    },
    async handler(args) {
      const runId = args.runId as string | undefined;

      if (runId) {
        const handle = deps.runManager.getActiveRunById(runId as UUIDv7);
        const result = handle ? safeProjection(handle) : null;
        return {
          content: [{ type: 'text', text: JSON.stringify(result) }],
        };
      }

      const allRuns = deps.runManager.getAllActiveRuns();
      const projected = allRuns.map(safeProjection);
      return {
        content: [{ type: 'text', text: JSON.stringify({ runs: projected }) }],
      };
    },
  };
}
