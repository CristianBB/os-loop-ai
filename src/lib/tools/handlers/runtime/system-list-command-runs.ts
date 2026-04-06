import type { ToolManifest, UUIDv7 } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';
import type { BridgeCommandRunListResponse } from '@/lib/bridge/contracts';

export interface SystemListCommandRunsDeps {
  listCommandRuns: () => Promise<BridgeCommandRunListResponse>;
  isBridgeCapable: () => boolean;
}

export const SYSTEM_LIST_COMMAND_RUNS_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-009000000006' as UUIDv7,
  name: 'system_list_command_runs',
  description:
    'List all command and install runs tracked by the OS Loop Bridge. Returns run IDs, status, and command summaries.',
  version: '1.0.0',
  inputSchema: {
    type: 'object',
    properties: {},
    required: [],
    additionalProperties: false,
  },
  outputSchema: {
    type: 'object',
    properties: {
      runs: { type: 'array' },
      error: { type: 'string' },
    },
  },
  permissions: [],
  requiredBindings: [],
  networkRequirements: [],
};

export function createSystemListCommandRunsHandler(deps: SystemListCommandRunsDeps): ToolHandler {
  return {
    manifest: SYSTEM_LIST_COMMAND_RUNS_MANIFEST,
    async execute(_args: Record<string, unknown>, _context: ToolExecutionContext): Promise<unknown> {
      if (!deps.isBridgeCapable()) {
        return { error: 'Bridge with system_tools capability required' };
      }
      const response = await deps.listCommandRuns();
      return { runs: [...response.runs] };
    },
  };
}
