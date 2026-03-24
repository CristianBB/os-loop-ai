import type { ToolManifest, UUIDv7 } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';

export interface RequestApprovalDeps {
  createRequest: (action: string, reason: string, options: string[]) => Promise<{ requestId: UUIDv7; status: string }>;
}

export const REQUEST_APPROVAL_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-000000000208' as UUIDv7,
  name: 'request_approval',
  description: 'Request user approval before taking a high-impact action. The run will pause until the user responds.',
  version: '1.0.0',
  inputSchema: {
    type: 'object',
    properties: {
      action: { type: 'string', description: 'Description of the action requiring approval' },
      reason: { type: 'string', description: 'Why this action requires approval' },
      options: { type: 'array', items: { type: 'string' }, description: 'Options to present to the user' },
    },
    required: ['action', 'reason', 'options'],
    additionalProperties: false,
  },
  outputSchema: {
    type: 'object',
    properties: {
      requestId: { type: 'string' },
      status: { type: 'string' },
    },
    required: ['requestId', 'status'],
  },
  permissions: [],
  requiredBindings: [],
  networkRequirements: [],
};

export function createRequestApprovalHandler(deps: RequestApprovalDeps): ToolHandler {
  return {
    manifest: REQUEST_APPROVAL_MANIFEST,
    async execute(args: Record<string, unknown>, _context: ToolExecutionContext): Promise<unknown> {
      const action = args.action as string;
      const reason = args.reason as string;
      const options = (args.options as string[]) ?? ['approve', 'deny'];
      return await deps.createRequest(action, reason, options);
    },
  };
}
