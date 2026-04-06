import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createHostBridge, BridgeNotAvailableError } from '../host-bridge-capability';
import type { BridgeHttpClient } from '@/lib/bridge/client/bridge-http-client';
import type { WorkspaceRunLifecycleService } from '@/lib/workspace-run/workspace-run-lifecycle.service';
import type { UUIDv7 } from '@/types';

function createMockBridgeClient(): BridgeHttpClient {
  return {
    getHealth: vi.fn(),
    getInfo: vi.fn(),
    getCapabilities: vi.fn(),
    listMcpServers: vi.fn(),
    createMcpServer: vi.fn(),
    updateMcpServer: vi.fn(),
    deleteMcpServer: vi.fn(),
    connectMcpServer: vi.fn(),
    disconnectMcpServer: vi.fn(),
    getMcpServerCapabilities: vi.fn(),
    callMcpTool: vi.fn(),
    getAwakeStatus: vi.fn(),
    acquireAwake: vi.fn(),
    releaseAwake: vi.fn(),
    listFilesystemTargets: vi.fn(),
    selectFilesystem: vi.fn(),
    readFilesystem: vi.fn(),
    writeFilesystem: vi.fn(),
    getSystemInfo: vi.fn().mockResolvedValue({
      os: { platform: 'macos', arch: 'aarch64', version: '14.0' },
      shell: { defaultShell: '/bin/zsh' },
      packageManagers: [
        { name: 'brew', available: true, path: '/opt/homebrew/bin/brew' },
        { name: 'npm', available: true, path: '/usr/local/bin/npm' },
      ],
    }),
    listSystemTools: vi.fn(),
    locateSystemTools: vi.fn().mockResolvedValue({
      tools: [
        { id: 'claude-code', displayName: 'Claude Code', status: 'installed', version: '1.0.0', path: '/usr/local/bin/claude', source: 'package_manager' },
      ],
    }),
    installSystemTool: vi.fn(),
    listToolRecipes: vi.fn(),
    resolveToolRecipe: vi.fn().mockResolvedValue({
      resolved: true,
      recipe: {
        toolId: 'claude-code',
        displayName: 'Claude Code',
        installMethod: { kind: 'package_manager', packageManager: 'npm', command: 'npm install -g @anthropic-ai/claude-code' },
        requestedVersion: null,
        verify: { command: 'claude', args: ['--version'] },
      },
    }),
    executeSystemCommand: vi.fn(),
    listCommandRuns: vi.fn(),
    getCommandRun: vi.fn(),
    terminateCommandRun: vi.fn(),
    getCommandPermissions: vi.fn(),
    getCommandPermission: vi.fn(),
    deleteCommandPermission: vi.fn(),
    listJobs: vi.fn(),
    getJob: vi.fn(),
    getBridgeRuntime: vi.fn(),
  } as BridgeHttpClient;
}

function createMockLifecycle(): WorkspaceRunLifecycleService {
  return {
    startRun: vi.fn(),
    transitionTo: vi.fn(),
    updateProgress: vi.fn(),
    createCheckpoint: vi.fn(),
    requestUserInput: vi.fn(),
    answerUserInput: vi.fn(),
    cancelUserInput: vi.fn(),
    cancelPendingInputsForRun: vi.fn().mockResolvedValue(undefined),
    expireUserInput: vi.fn(),
    trackBridgeJob: vi.fn().mockResolvedValue({
      id: 'bjr-001',
      runId: 'run-001',
      bridgeRunId: 'bridge-run-001',
      kind: 'command',
      status: 'queued',
      requestId: 'req-001',
      summary: { command: 'git', toolId: null },
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    }),
    updateBridgeJobStatus: vi.fn(),
    markRecoverable: vi.fn(),
    markFailed: vi.fn(),
    markCompleted: vi.fn(),
    markCancelled: vi.fn(),
    acknowledgeReviewRequired: vi.fn(),
    retryFromCheckpoint: vi.fn(),
    discardDirtyState: vi.fn(),
  } as unknown as WorkspaceRunLifecycleService;
}

describe('host-bridge-capability', () => {
  const runId = 'run-001' as UUIDv7;
  const skillId = 'skill-001' as UUIDv7;
  let requestCounter: number;

  beforeEach(() => {
    requestCounter = 0;
  });

  const generateRequestId = () => `req-${++requestCounter}`;

  describe('when bridge client is not provided', () => {
    it('isAvailable returns false', () => {
      const bridge = createHostBridge({
        bridgeClient: undefined,
        lifecycleService: createMockLifecycle(),
        runId,
        skillId,
        generateRequestId,
      });
      expect(bridge.isAvailable()).toBe(false);
    });

    it('executeCommand throws BridgeNotAvailableError', async () => {
      const bridge = createHostBridge({
        bridgeClient: undefined,
        lifecycleService: createMockLifecycle(),
        runId,
        skillId,
        generateRequestId,
      });
      await expect(bridge.executeCommand({
        command: 'git',
        args: ['init'],
        workingDirectory: '/tmp/project',
        reason: 'Initialize repository',
      })).rejects.toThrow(BridgeNotAvailableError);
    });

    it('installTool throws BridgeNotAvailableError', async () => {
      const bridge = createHostBridge({
        bridgeClient: undefined,
        lifecycleService: createMockLifecycle(),
        runId,
        skillId,
        generateRequestId,
      });
      await expect(bridge.installTool({
        toolId: 'claude-code',
        reason: 'Install Claude Code for implementation',
      })).rejects.toThrow(BridgeNotAvailableError);
    });

    it('locateTools throws BridgeNotAvailableError', async () => {
      const bridge = createHostBridge({
        bridgeClient: undefined,
        lifecycleService: createMockLifecycle(),
        runId,
        skillId,
        generateRequestId,
      });
      await expect(bridge.locateTools(['claude-code'])).rejects.toThrow(BridgeNotAvailableError);
    });

    it('waitForJob throws BridgeNotAvailableError', async () => {
      const bridge = createHostBridge({
        bridgeClient: undefined,
        lifecycleService: createMockLifecycle(),
        runId,
        skillId,
        generateRequestId,
      });
      await expect(bridge.waitForJob('bridge-run-001')).rejects.toThrow(BridgeNotAvailableError);
    });
  });

  describe('when bridge client is provided', () => {
    let client: BridgeHttpClient;
    let lifecycle: WorkspaceRunLifecycleService;

    beforeEach(() => {
      client = createMockBridgeClient();
      lifecycle = createMockLifecycle();
    });

    it('isAvailable returns true', () => {
      const bridge = createHostBridge({
        bridgeClient: client,
        lifecycleService: lifecycle,
        runId,
        skillId,
        generateRequestId,
      });
      expect(bridge.isAvailable()).toBe(true);
    });

    describe('executeCommand', () => {
      it('delegates to client and tracks job on acceptance', async () => {
        (client.executeSystemCommand as ReturnType<typeof vi.fn>).mockResolvedValue({
          accepted: true,
          runId: 'bridge-run-001',
          decision: { source: 'whitelist', message: 'Matched whitelist rule' },
        });

        const bridge = createHostBridge({
          bridgeClient: client,
          lifecycleService: lifecycle,
          runId,
          skillId,
          generateRequestId,
        });

        const result = await bridge.executeCommand({
          command: 'git',
          args: ['init'],
          workingDirectory: '/tmp/project',
          reason: 'Initialize repository',
        });

        expect(result).toEqual({
          accepted: true,
          bridgeRunId: 'bridge-run-001',
          requestId: 'req-1',
        });

        expect(client.executeSystemCommand).toHaveBeenCalledWith(
          expect.objectContaining({
            command: 'git',
            args: ['init'],
            workingDirectory: '/tmp/project',
            reason: 'Initialize repository',
            context: { source: 'skill', skillId, taskId: null, runId },
          }),
        );

        expect(lifecycle.trackBridgeJob).toHaveBeenCalledWith(runId, {
          bridgeRunId: 'bridge-run-001',
          kind: 'command',
          requestId: 'req-1',
          command: 'git',
        });
      });

      it('returns structured rejection without tracking job', async () => {
        (client.executeSystemCommand as ReturnType<typeof vi.fn>).mockResolvedValue({
          accepted: false,
          reason: { code: 'rejected_by_user', message: 'User denied this command' },
        });

        const bridge = createHostBridge({
          bridgeClient: client,
          lifecycleService: lifecycle,
          runId,
          skillId,
          generateRequestId,
        });

        const result = await bridge.executeCommand({
          command: 'rm',
          args: ['-rf', '/'],
          workingDirectory: null,
          reason: 'Test rejection',
        });

        expect(result).toEqual({
          accepted: false,
          code: 'rejected_by_user',
          message: 'User denied this command',
        });

        expect(lifecycle.trackBridgeJob).not.toHaveBeenCalled();
      });
    });

    describe('installTool', () => {
      it('resolves recipe and installs on acceptance', async () => {
        (client.installSystemTool as ReturnType<typeof vi.fn>).mockResolvedValue({
          accepted: true,
          runId: 'bridge-install-001',
          decision: { source: 'user_allowed', message: 'User approved installation' },
        });

        const bridge = createHostBridge({
          bridgeClient: client,
          lifecycleService: lifecycle,
          runId,
          skillId,
          generateRequestId,
        });

        const result = await bridge.installTool({
          toolId: 'claude-code',
          reason: 'Install Claude Code for implementation phase',
        });

        expect(result).toEqual({
          accepted: true,
          bridgeRunId: 'bridge-install-001',
        });

        expect(client.getSystemInfo).toHaveBeenCalled();
        expect(client.resolveToolRecipe).toHaveBeenCalledWith(
          expect.objectContaining({ toolId: 'claude-code', platform: 'macos' }),
        );
        expect(client.installSystemTool).toHaveBeenCalledWith(
          expect.objectContaining({
            toolId: 'claude-code',
            context: { source: 'skill', skillId, taskId: null, runId },
          }),
        );
        expect(lifecycle.trackBridgeJob).toHaveBeenCalledWith(runId, expect.objectContaining({
          bridgeRunId: 'bridge-install-001',
          kind: 'install',
          toolId: 'claude-code',
        }));
      });

      it('returns rejection when recipe cannot be resolved', async () => {
        (client.resolveToolRecipe as ReturnType<typeof vi.fn>).mockResolvedValue({
          resolved: false,
          reason: { code: 'tool_not_found', message: 'No recipe for "unknown-tool"' },
        });

        const bridge = createHostBridge({
          bridgeClient: client,
          lifecycleService: lifecycle,
          runId,
          skillId,
          generateRequestId,
        });

        const result = await bridge.installTool({
          toolId: 'unknown-tool',
          reason: 'Test',
        });

        expect(result).toEqual({
          accepted: false,
          code: 'tool_not_found',
          message: 'No recipe for "unknown-tool"',
        });
      });
    });

    describe('locateTools', () => {
      it('delegates to client and returns tool info', async () => {
        const bridge = createHostBridge({
          bridgeClient: client,
          lifecycleService: lifecycle,
          runId,
          skillId,
          generateRequestId,
        });

        const result = await bridge.locateTools(['claude-code']);
        expect(result.tools).toHaveLength(1);
        expect(result.tools[0]).toEqual({
          id: 'claude-code',
          status: 'installed',
          version: '1.0.0',
          path: '/usr/local/bin/claude',
        });
      });
    });

    describe('waitForJob', () => {
      it('polls until completed and returns outcome', async () => {
        const getCommandRun = client.getCommandRun as ReturnType<typeof vi.fn>;
        getCommandRun
          .mockResolvedValueOnce({ runId: 'br-1', status: 'running', stdout: '', stderr: '', exitCode: null })
          .mockResolvedValueOnce({ runId: 'br-1', status: 'completed', stdout: 'done', stderr: '', exitCode: 0 });

        const bridge = createHostBridge({
          bridgeClient: client,
          lifecycleService: lifecycle,
          runId,
          skillId,
          generateRequestId,
        });

        const result = await bridge.waitForJob('br-1');
        expect(result).toEqual({
          status: 'completed',
          exitCode: 0,
          stdout: 'done',
          stderr: '',
        });
        expect(getCommandRun).toHaveBeenCalledTimes(2);
      });

      it('returns failed outcome on failure', async () => {
        (client.getCommandRun as ReturnType<typeof vi.fn>).mockResolvedValue({
          runId: 'br-2',
          status: 'failed',
          stdout: '',
          stderr: 'permission denied',
          exitCode: 1,
        });

        const bridge = createHostBridge({
          bridgeClient: client,
          lifecycleService: lifecycle,
          runId,
          skillId,
          generateRequestId,
        });

        const result = await bridge.waitForJob('br-2');
        expect(result).toEqual({
          status: 'failed',
          reason: 'permission denied',
        });
      });

      it('returns terminated outcome', async () => {
        (client.getCommandRun as ReturnType<typeof vi.fn>).mockResolvedValue({
          runId: 'br-3',
          status: 'terminated',
          stdout: '',
          stderr: '',
          exitCode: null,
        });

        const bridge = createHostBridge({
          bridgeClient: client,
          lifecycleService: lifecycle,
          runId,
          skillId,
          generateRequestId,
        });

        const result = await bridge.waitForJob('br-3');
        expect(result).toEqual({ status: 'terminated' });
      });
    });
  });
});
