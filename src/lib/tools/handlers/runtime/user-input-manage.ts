import type { ToolManifest, UUIDv7 } from '@/types';
import type { WorkspaceRunLifecycleService } from '@/lib/workspace-run/workspace-run-lifecycle.service';
import type { UserInputRequestRepository } from '@/lib/db/repositories/interfaces';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';

export interface UserInputManageDeps {
  lifecycleService: WorkspaceRunLifecycleService;
  inputRepo: UserInputRequestRepository;
}

export const USER_INPUT_MANAGE_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-00a000000003' as UUIDv7,
  name: 'user_input_manage',
  description:
    'Manage user input requests from workspace runs. Actions: list, list_pending, answer. User input requests are structured prompts that block a run until the user provides a response. They are NOT freeform chat messages.',
  version: '1.0.0',
  inputSchema: {
    type: 'object',
    properties: {
      action: {
        type: 'string',
        enum: ['list', 'list_pending', 'answer'],
        description: 'The action to perform',
      },
      runId: {
        type: 'string',
        description: 'Run ID (required for list, list_pending)',
      },
      requestId: {
        type: 'string',
        description: 'Request ID (required for answer)',
      },
      response: {
        type: 'object',
        description: 'Response data matching the request inputSchema (required for answer)',
      },
    },
    required: ['action'],
    additionalProperties: false,
  },
  outputSchema: {
    type: 'object',
    properties: {
      success: { type: 'boolean' },
      requests: { type: 'array' },
      error: { type: 'string' },
    },
    required: ['success'],
  },
  permissions: [],
  requiredBindings: [],
  networkRequirements: [],
};

export function createUserInputManageHandler(deps: UserInputManageDeps): ToolHandler {
  const { lifecycleService, inputRepo } = deps;

  return {
    manifest: USER_INPUT_MANAGE_MANIFEST,
    async execute(args: Record<string, unknown>, _context: ToolExecutionContext): Promise<unknown> {
      const action = args.action as string;

      switch (action) {
        case 'list': {
          const runId = args.runId as string | undefined;
          if (!runId) {
            return { success: false, error: 'list requires runId' };
          }
          const requests = await inputRepo.listByRun(runId as UUIDv7);
          return { success: true, requests };
        }

        case 'list_pending': {
          const runId = args.runId as string | undefined;
          if (!runId) {
            return { success: false, error: 'list_pending requires runId' };
          }
          const requests = await inputRepo.listPendingByRun(runId as UUIDv7);
          return { success: true, requests };
        }

        case 'answer': {
          const requestId = args.requestId as string | undefined;
          const response = args.response as Record<string, unknown> | undefined;
          if (!requestId) {
            return { success: false, error: 'answer requires requestId' };
          }
          if (!response) {
            return { success: false, error: 'answer requires response' };
          }
          try {
            await lifecycleService.answerUserInput(requestId as UUIDv7, response);
            return { success: true };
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
