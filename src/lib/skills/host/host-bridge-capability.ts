import type { UUIDv7, SkillHostBridge, BridgeCommandResult, BridgeInstallResult, BridgeLocateResult, BridgeJobOutcome } from '@/types';
import type { BridgeHttpClient } from '@/lib/bridge/client/bridge-http-client';
import type { WorkspaceRunLifecycleService } from '@/lib/workspace-run/workspace-run-lifecycle.service';
import type { BridgeCommandRunStatus } from '@/lib/bridge/contracts/system';

export class BridgeNotAvailableError extends Error {
  constructor() {
    super('Bridge is not available. Connect the bridge before using bridge capabilities.');
    this.name = 'BridgeNotAvailableError';
  }
}

export interface HostBridgeDeps {
  bridgeClient?: BridgeHttpClient;
  /** Optional — only needed for executeCommand/installTool (bridge job tracking). */
  lifecycleService?: WorkspaceRunLifecycleService;
  runId: UUIDv7;
  skillId: UUIDv7;
  generateRequestId: () => string;
}

const POLL_INTERVAL_MS = 2000;

const TERMINAL_STATUSES: ReadonlySet<BridgeCommandRunStatus> = new Set([
  'completed', 'failed', 'terminated',
]);

export function createHostBridge(deps: HostBridgeDeps): SkillHostBridge {
  const { bridgeClient, lifecycleService, runId, skillId, generateRequestId } = deps;

  function assertAvailable(): asserts bridgeClient is BridgeHttpClient {
    if (!bridgeClient) {
      throw new BridgeNotAvailableError();
    }
  }

  return {
    isAvailable(): boolean {
      return bridgeClient != null;
    },

    async executeCommand(opts): Promise<BridgeCommandResult> {
      assertAvailable();

      const requestId = generateRequestId();
      const response = await bridgeClient.executeSystemCommand({
        command: opts.command,
        args: opts.args,
        workingDirectory: opts.workingDirectory,
        env: opts.env ?? {},
        reason: opts.reason,
        requestId,
        timeoutMs: opts.timeoutMs ?? 300_000,
        context: {
          source: 'skill',
          skillId,
          taskId: null,
          runId,
        },
      });

      if (!response.accepted) {
        return {
          accepted: false,
          code: response.reason.code,
          message: response.reason.message,
        };
      }

      if (lifecycleService) {
        await lifecycleService.trackBridgeJob(runId, {
          bridgeRunId: response.runId,
          kind: 'command',
          requestId,
          command: opts.command,
        });
      }

      return {
        accepted: true,
        bridgeRunId: response.runId,
        requestId,
      };
    },

    async installTool(opts): Promise<BridgeInstallResult> {
      assertAvailable();

      const requestId = generateRequestId();

      // Resolve recipe for the tool
      const sysInfo = await bridgeClient.getSystemInfo();
      const availablePMs = sysInfo.packageManagers
        .filter((pm) => pm.available)
        .map((pm) => pm.name);

      const resolved = await bridgeClient.resolveToolRecipe({
        toolId: opts.toolId,
        platform: sysInfo.os.platform,
        architecture: sysInfo.os.arch,
        availablePackageManagers: availablePMs,
        requestedVersion: null,
      });

      if (!resolved.resolved) {
        return {
          accepted: false,
          code: resolved.reason.code,
          message: resolved.reason.message,
        };
      }

      const response = await bridgeClient.installSystemTool({
        toolId: resolved.recipe.toolId,
        displayName: resolved.recipe.displayName,
        installMethod: resolved.recipe.installMethod,
        requestedVersion: resolved.recipe.requestedVersion,
        reason: opts.reason,
        requestId,
        verifyCommand: resolved.recipe.verify,
        context: {
          source: 'skill',
          skillId,
          taskId: null,
          runId,
        },
      });

      if (!response.accepted) {
        return {
          accepted: false,
          code: response.reason.code,
          message: response.reason.message,
        };
      }

      if (lifecycleService) {
        await lifecycleService.trackBridgeJob(runId, {
          bridgeRunId: response.runId,
          kind: 'install',
          requestId,
          command: opts.toolId,
          toolId: opts.toolId,
        });
      }

      return {
        accepted: true,
        bridgeRunId: response.runId,
      };
    },

    async locateTools(toolNames): Promise<BridgeLocateResult> {
      assertAvailable();

      const response = await bridgeClient.locateSystemTools({ toolNames });
      return {
        tools: response.tools.map((t) => ({
          id: t.id,
          status: t.status,
          version: t.version,
          path: t.path,
        })),
      };
    },

    async waitForJob(bridgeRunId): Promise<BridgeJobOutcome> {
      assertAvailable();

      // eslint-disable-next-line no-constant-condition
      while (true) {
        const detail = await bridgeClient.getCommandRun(bridgeRunId);

        if (TERMINAL_STATUSES.has(detail.status)) {
          if (detail.status === 'completed') {
            return {
              status: 'completed',
              exitCode: detail.exitCode ?? 0,
              stdout: detail.stdout,
              stderr: detail.stderr,
            };
          }
          if (detail.status === 'terminated') {
            return { status: 'terminated' };
          }
          // failed
          return {
            status: 'failed',
            reason: detail.stderr || `Command failed with exit code ${detail.exitCode}`,
          };
        }

        await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
      }
    },
  };
}
