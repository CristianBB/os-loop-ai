import type { ToolManifest, UUIDv7 } from '@/types';
import type { WorkspaceRunLifecycleService } from '@/lib/workspace-run/workspace-run-lifecycle.service';
import type { WorkspaceRunRepository } from '@/lib/db/repositories/interfaces';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';
import { isTerminalStatus } from '@/lib/workspace-run/workspace-run-state-machine';

export interface RunManageDeps {
  lifecycleService: WorkspaceRunLifecycleService;
  runRepo: WorkspaceRunRepository;
}

export const RUN_MANAGE_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-00a000000002' as UUIDv7,
  name: 'run_manage',
  description:
    'Manage workspace runs. Actions: list_by_workspace, get, pause, resume, cancel, retry. Workspace runs represent long-running skill execution contexts with distinct waiting states (waiting_user_input, waiting_approval, waiting_bridge_job), recovery semantics, and checkpoints. These are NOT periodic/scheduled tasks.',
  version: '1.0.0',
  inputSchema: {
    type: 'object',
    properties: {
      action: {
        type: 'string',
        enum: ['list_by_workspace', 'get', 'pause', 'resume', 'cancel', 'retry'],
        description: 'The action to perform',
      },
      runId: {
        type: 'string',
        description: 'Run ID (required for get, pause, resume, cancel, retry)',
      },
      workspaceId: {
        type: 'string',
        description: 'Workspace ID (required for list_by_workspace)',
      },
    },
    required: ['action'],
    additionalProperties: false,
  },
  outputSchema: {
    type: 'object',
    properties: {
      success: { type: 'boolean' },
      run: { type: 'object' },
      runs: { type: 'array' },
      error: { type: 'string' },
    },
    required: ['success'],
  },
  permissions: [],
  requiredBindings: [],
  networkRequirements: [],
};

export function createRunManageHandler(deps: RunManageDeps): ToolHandler {
  const { lifecycleService, runRepo } = deps;

  return {
    manifest: RUN_MANAGE_MANIFEST,
    async execute(args: Record<string, unknown>, _context: ToolExecutionContext): Promise<unknown> {
      const action = args.action as string;

      switch (action) {
        case 'list_by_workspace': {
          const workspaceId = args.workspaceId as string | undefined;
          if (!workspaceId) {
            return { success: false, error: 'list_by_workspace requires workspaceId' };
          }
          const runs = await runRepo.listByWorkspace(workspaceId as UUIDv7);
          return { success: true, runs };
        }

        case 'get': {
          const runId = args.runId as string | undefined;
          if (!runId) {
            return { success: false, error: 'get requires runId' };
          }
          const run = await runRepo.get(runId as UUIDv7);
          if (!run) {
            return { success: false, error: `Run not found: ${runId}` };
          }
          return { success: true, run };
        }

        case 'pause': {
          const runId = args.runId as string | undefined;
          if (!runId) {
            return { success: false, error: 'pause requires runId' };
          }
          try {
            const run = await lifecycleService.transitionTo(runId as UUIDv7, 'paused', 'agent requested pause');
            return { success: true, run };
          } catch (err) {
            return { success: false, error: (err as Error).message };
          }
        }

        case 'resume': {
          const runId = args.runId as string | undefined;
          if (!runId) {
            return { success: false, error: 'resume requires runId' };
          }
          try {
            const run = await lifecycleService.transitionTo(runId as UUIDv7, 'running', 'agent requested resume');
            return { success: true, run };
          } catch (err) {
            return { success: false, error: (err as Error).message };
          }
        }

        case 'cancel': {
          const runId = args.runId as string | undefined;
          if (!runId) {
            return { success: false, error: 'cancel requires runId' };
          }
          try {
            await lifecycleService.markCancelled(runId as UUIDv7);
            const run = await runRepo.get(runId as UUIDv7);
            return { success: true, run };
          } catch (err) {
            return { success: false, error: (err as Error).message };
          }
        }

        case 'retry': {
          const runId = args.runId as string | undefined;
          if (!runId) {
            return { success: false, error: 'retry requires runId' };
          }
          const existing = await runRepo.get(runId as UUIDv7);
          if (!existing) {
            return { success: false, error: `Run not found: ${runId}` };
          }
          if (existing.status === 'completed' || existing.status === 'cancelled') {
            return { success: false, error: `Cannot retry a ${existing.status} run.` };
          }
          try {
            if (existing.status === 'failed') {
              // Failed runs are terminal — start a fresh run for the same workspace/skill/phase
              const run = await lifecycleService.startRun(existing.workspaceId, existing.skillId, existing.currentPhase ?? undefined);
              return { success: true, run };
            }
            const run = await lifecycleService.transitionTo(runId as UUIDv7, 'running', 'agent requested retry');
            return { success: true, run };
          } catch (err) {
            return { success: false, error: (err as Error).message };
          }
        }

        default:
          return { success: false, error: `Unknown action: ${action}` };
      }
    },
  };
}
