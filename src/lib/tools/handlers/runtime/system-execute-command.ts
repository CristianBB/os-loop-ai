import type { ToolManifest, UUIDv7 } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';
import type { BridgeSystemExecuteRequest, BridgeSystemExecuteResponse } from '@/lib/bridge/contracts';
import type { ExecutionSecretTracker, InterpolationDeps } from '@/lib/secrets';
import {
  containsPlaceholders,
  interpolateString,
  interpolateStringArray,
  interpolateRecord,
} from '@/lib/secrets';

export interface SystemExecuteCommandDeps {
  executeSystemCommand: (req: BridgeSystemExecuteRequest) => Promise<BridgeSystemExecuteResponse>;
  isBridgeCapable: () => boolean;
  decryptSecret?: (secretId: string) => Promise<string>;
  executionSecretTracker?: ExecutionSecretTracker;
}

export const SYSTEM_EXECUTE_COMMAND_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-009000000005' as UUIDv7,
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
      decision: {
        type: 'object',
        properties: {
          source: { type: 'string' },
          message: { type: 'string' },
        },
      },
      rejection: {
        type: 'object',
        properties: {
          code: { type: 'string' },
          message: { type: 'string' },
        },
      },
    },
  },
  permissions: [],
  requiredBindings: [],
  networkRequirements: [],
};

export function createSystemExecuteCommandHandler(deps: SystemExecuteCommandDeps): ToolHandler {
  return {
    manifest: SYSTEM_EXECUTE_COMMAND_MANIFEST,
    async execute(args: Record<string, unknown>, context: ToolExecutionContext): Promise<unknown> {
      if (!deps.isBridgeCapable()) {
        return { error: 'Bridge with system_tools capability required' };
      }

      const rawCommand = args.command as string;
      const rawArgs = (args.args as string[]) ?? [];
      const rawWorkingDirectory = (args.workingDirectory as string | null) ?? null;
      const rawEnv = (args.env as Record<string, string>) ?? {};

      const hasSecrets =
        deps.decryptSecret &&
        deps.executionSecretTracker &&
        (containsPlaceholders(rawCommand) ||
          rawArgs.some(containsPlaceholders) ||
          (rawWorkingDirectory !== null && containsPlaceholders(rawWorkingDirectory)) ||
          Object.values(rawEnv).some(containsPlaceholders));

      let resolvedCommand = rawCommand;
      let resolvedArgs = rawArgs;
      let resolvedWorkingDirectory = rawWorkingDirectory;
      let resolvedEnv = rawEnv;
      const allSecrets = new Map<string, string>();

      if (hasSecrets) {
        const interpolationDeps: InterpolationDeps = { decryptSecret: deps.decryptSecret! };

        try {
          const cmdResult = await interpolateString(rawCommand, interpolationDeps);
          resolvedCommand = cmdResult.resolved;
          for (const [k, v] of cmdResult.secretsUsed) allSecrets.set(k, v);

          const argsResult = await interpolateStringArray(rawArgs, interpolationDeps);
          resolvedArgs = argsResult.resolved;
          for (const [k, v] of argsResult.secretsUsed) allSecrets.set(k, v);

          if (rawWorkingDirectory !== null) {
            const wdResult = await interpolateString(rawWorkingDirectory, interpolationDeps);
            resolvedWorkingDirectory = wdResult.resolved;
            for (const [k, v] of wdResult.secretsUsed) allSecrets.set(k, v);
          }

          const envResult = await interpolateRecord(rawEnv, interpolationDeps);
          resolvedEnv = envResult.resolved;
          for (const [k, v] of envResult.secretsUsed) allSecrets.set(k, v);
        } catch (err) {
          return { error: `Secret interpolation failed: ${err instanceof Error ? err.message : String(err)}` };
        }
      }

      const req: BridgeSystemExecuteRequest = {
        command: resolvedCommand,
        args: resolvedArgs,
        workingDirectory: resolvedWorkingDirectory,
        env: resolvedEnv,
        reason: args.reason as string,
        requestId: args.requestId as string,
        timeoutMs: (args.timeoutMs as number) ?? 300000,
        context: {
          source: context.skillId ? 'skill' : 'agent_runtime',
          skillId: context.skillId ?? null,
          taskId: context.taskId ?? null,
          runId: context.runId ?? null,
        },
        ...(hasSecrets
          ? {
              commandTemplate: rawCommand,
              argsTemplate: rawArgs,
              workingDirectoryTemplate: rawWorkingDirectory,
              envTemplate: rawEnv,
            }
          : {}),
      };

      const response = await deps.executeSystemCommand(req);
      if (response.accepted) {
        if (hasSecrets && allSecrets.size > 0) {
          deps.executionSecretTracker!.registerSecrets(response.runId, allSecrets);
        }
        return { accepted: true, runId: response.runId, decision: response.decision };
      }
      return { accepted: false, rejection: response.reason };
    },
  };
}
