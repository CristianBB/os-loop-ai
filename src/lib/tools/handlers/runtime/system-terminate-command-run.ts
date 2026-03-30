import type { ToolManifest, UUIDv7 } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';
import type { BridgeCommandTerminateResponse } from '@/lib/bridge/contracts';

export interface SystemTerminateCommandRunDeps {
  terminateCommandRun: (runId: string) => Promise<BridgeCommandTerminateResponse>;
  isBridgeCapable: () => boolean;
}

export const SYSTEM_TERMINATE_COMMAND_RUN_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-000000000507' as UUIDv7,
  name: 'system_terminate_command_run',
  description:
    'Terminate a running command or install process on the host machine via the OS Loop Bridge.',
  version: '1.0.0',
  inputSchema: {
    type: 'object',
    properties: {
      runId: { type: 'string', description: 'The run ID to terminate' },
    },
    required: ['runId'],
    additionalProperties: false,
  },
  outputSchema: {
    type: 'object',
    properties: {
      terminated: { type: 'boolean' },
      error: { type: 'string' },
    },
  },
  permissions: [],
  requiredBindings: [],
  networkRequirements: [],
};

export function createSystemTerminateCommandRunHandler(deps: SystemTerminateCommandRunDeps): ToolHandler {
  return {
    manifest: SYSTEM_TERMINATE_COMMAND_RUN_MANIFEST,
    async execute(args: Record<string, unknown>, _context: ToolExecutionContext): Promise<unknown> {
      if (!deps.isBridgeCapable()) {
        return { error: 'Bridge with system_tools capability required' };
      }
      const runId = args.runId as string;
      const response = await deps.terminateCommandRun(runId);
      return { terminated: response.terminated };
    },
  };
}
