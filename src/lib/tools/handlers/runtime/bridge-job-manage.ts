import type { ToolManifest, UUIDv7 } from '@/types';
import type { BridgeJobRefRepository } from '@/lib/db/repositories/interfaces';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';

export interface BridgeJobManageDeps {
  bridgeJobRepo: BridgeJobRefRepository;
}

export const BRIDGE_JOB_MANAGE_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-000000000502' as UUIDv7,
  name: 'bridge_job_manage',
  description:
    'Inspect bridge jobs associated with workspace runs. Actions: list, get. Bridge jobs track command executions, tool installations, and tool runs delegated to the OS Loop Bridge. This tool is read-only; bridge job status is updated by the reconciler.',
  version: '1.0.0',
  inputSchema: {
    type: 'object',
    properties: {
      action: {
        type: 'string',
        enum: ['list', 'get'],
        description: 'The action to perform',
      },
      runId: {
        type: 'string',
        description: 'Run ID (required for list)',
      },
      jobId: {
        type: 'string',
        description: 'Bridge job ref ID (required for get)',
      },
    },
    required: ['action'],
    additionalProperties: false,
  },
  outputSchema: {
    type: 'object',
    properties: {
      success: { type: 'boolean' },
      jobs: { type: 'array' },
      job: { type: 'object' },
      error: { type: 'string' },
    },
    required: ['success'],
  },
  permissions: [],
  requiredBindings: [],
  networkRequirements: [],
};

export function createBridgeJobManageHandler(deps: BridgeJobManageDeps): ToolHandler {
  const { bridgeJobRepo } = deps;

  return {
    manifest: BRIDGE_JOB_MANAGE_MANIFEST,
    async execute(args: Record<string, unknown>, _context: ToolExecutionContext): Promise<unknown> {
      const action = args.action as string;

      switch (action) {
        case 'list': {
          const runId = args.runId as string | undefined;
          if (!runId) {
            return { success: false, error: 'list requires runId' };
          }
          const jobs = await bridgeJobRepo.listByRun(runId as UUIDv7);
          return { success: true, jobs };
        }

        case 'get': {
          const jobId = args.jobId as string | undefined;
          if (!jobId) {
            return { success: false, error: 'get requires jobId' };
          }
          const job = await bridgeJobRepo.get(jobId as UUIDv7);
          if (!job) {
            return { success: false, error: `Bridge job not found: ${jobId}` };
          }
          return { success: true, job };
        }

        default:
          return { success: false, error: `Unknown action: ${action}` };
      }
    },
  };
}
