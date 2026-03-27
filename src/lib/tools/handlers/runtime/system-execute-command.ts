import type { ToolManifest, UUIDv7 } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';
import type { BridgeSystemExecuteRequest, BridgeSystemExecuteResponse } from '@/lib/bridge/contracts';

export interface SystemExecuteCommandDeps {
  executeSystemCommand: (req: BridgeSystemExecuteRequest) => Promise<BridgeSystemExecuteResponse>;
  isBridgeCapable: () => boolean;
}

export const SYSTEM_EXECUTE_COMMAND_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-000000000504' as UUIDv7,
  name: 'system_execute_command',
  description:
    'Execute a command on the host machine via the OS Loop Bridge. Returns a run ID to track execution. Use system_get_command_run to retrieve output.',
  version: '1.0.0',
  inputSchema: {
    type: 'object',
    properties: {
      command: { type: 'string', description: 'Command to execute' },
      args: { type: 'array', items: { type: 'string' }, description: 'Command arguments' },
      workingDirectory: { type: 'string', nullable: true, description: 'Working directory' },
      env: { type: 'object', additionalProperties: { type: 'string' }, description: 'Environment variables' },
      reason: { type: 'string', description: 'Why this command needs to run' },
      requestId: { type: 'string', description: 'Unique request correlation ID' },
      timeoutMs: { type: 'number', description: 'Timeout in milliseconds', default: 300000 },
    },
    required: ['command', 'args', 'reason', 'requestId'],
    additionalProperties: false,
  },
  outputSchema: {
    type: 'object',
    properties: {
      accepted: { type: 'boolean' },
      runId: { type: 'string' },
      error: { type: 'string' },
    },
  },
  permissions: [],
  requiredBindings: [],
  networkRequirements: [],
};

export function createSystemExecuteCommandHandler(deps: SystemExecuteCommandDeps): ToolHandler {
  return {
    manifest: SYSTEM_EXECUTE_COMMAND_MANIFEST,
    async execute(args: Record<string, unknown>, _context: ToolExecutionContext): Promise<unknown> {
      if (!deps.isBridgeCapable()) {
        return { error: 'Bridge with system_tools capability required' };
      }
      const req: BridgeSystemExecuteRequest = {
        command: args.command as string,
        args: (args.args as string[]) ?? [],
        workingDirectory: (args.workingDirectory as string | null) ?? null,
        env: (args.env as Record<string, string>) ?? {},
        reason: args.reason as string,
        requestId: args.requestId as string,
        timeoutMs: (args.timeoutMs as number) ?? 300000,
      };
      const response = await deps.executeSystemCommand(req);
      return { accepted: response.accepted, runId: response.runId };
    },
  };
}
