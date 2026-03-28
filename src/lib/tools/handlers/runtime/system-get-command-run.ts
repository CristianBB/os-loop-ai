import type { ToolManifest, UUIDv7 } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';
import type { BridgeCommandRunDetail } from '@/lib/bridge/contracts';
import type { ExecutionSecretTracker } from '@/lib/secrets';
import { redactString } from '@/lib/secrets';

export interface SystemGetCommandRunDeps {
  getCommandRun: (runId: string) => Promise<BridgeCommandRunDetail>;
  isBridgeCapable: () => boolean;
  executionSecretTracker?: ExecutionSecretTracker;
}

export const SYSTEM_GET_COMMAND_RUN_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-000000000506' as UUIDv7,
  name: 'system_get_command_run',
  description:
    'Get detailed information about a specific command or install run, including stdout, stderr, exit code, and status.',
  version: '1.0.0',
  inputSchema: {
    type: 'object',
    properties: {
      runId: { type: 'string', description: 'The run ID to retrieve' },
    },
    required: ['runId'],
    additionalProperties: false,
  },
  outputSchema: {
    type: 'object',
    properties: {
      runId: { type: 'string' },
      kind: { type: 'string' },
      status: { type: 'string' },
      exitCode: { type: 'number', nullable: true },
      stdout: { type: 'string' },
      stderr: { type: 'string' },
      error: { type: 'string' },
    },
  },
  permissions: [],
  requiredBindings: [],
  networkRequirements: [],
};

const TERMINAL_STATUSES = new Set(['completed', 'failed', 'terminated']);

export function createSystemGetCommandRunHandler(deps: SystemGetCommandRunDeps): ToolHandler {
  return {
    manifest: SYSTEM_GET_COMMAND_RUN_MANIFEST,
    async execute(args: Record<string, unknown>, _context: ToolExecutionContext): Promise<unknown> {
      if (!deps.isBridgeCapable()) {
        return { error: 'Bridge with system_tools capability required' };
      }
      const runId = args.runId as string;
      const detail = await deps.getCommandRun(runId);

      let stdout = detail.stdout;
      let stderr = detail.stderr;
      let command = detail.command;

      if (deps.executionSecretTracker) {
        const redactionCtx = deps.executionSecretTracker.getRedactionContext(detail.runId);
        if (redactionCtx) {
          stdout = redactString(stdout, redactionCtx);
          stderr = redactString(stderr, redactionCtx);
          command = {
            command: redactString(detail.command.command, redactionCtx),
            args: detail.command.args.map((a) => redactString(a, redactionCtx)),
          };
        }
        if (TERMINAL_STATUSES.has(detail.status)) {
          deps.executionSecretTracker.cleanup(detail.runId);
        }
      }

      return {
        runId: detail.runId,
        kind: detail.kind,
        status: detail.status,
        startedAt: detail.startedAt,
        finishedAt: detail.finishedAt,
        requestId: detail.requestId,
        command,
        exitCode: detail.exitCode,
        stdout,
        stderr,
        toolId: detail.toolId,
      };
    },
  };
}
