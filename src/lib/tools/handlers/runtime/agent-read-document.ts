import type { ToolManifest, UUIDv7 } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';

export interface AgentReadDocumentDeps {
  readDocument: (documentType: string) => Promise<Record<string, unknown> | null>;
}

export const AGENT_READ_DOCUMENT_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-000000000211' as UUIDv7,
  name: 'agent_read_document',
  description:
    'Read the current contents of an agent document. Use this to inspect current state before making modifications with self_modify_document.',
  version: '1.0.0',
  inputSchema: {
    type: 'object',
    properties: {
      documentType: {
        type: 'string',
        enum: [
          'user_model',
          'agent_profile',
          'identity_definition',
          'soul_definition',
          'policy_set',
          'agent_settings',
        ],
        description: 'Which agent document to read',
      },
    },
    required: ['documentType'],
    additionalProperties: false,
  },
  outputSchema: {
    type: 'object',
    properties: {
      documentType: { type: 'string' },
      exists: { type: 'boolean' },
      content: {},
    },
    required: ['documentType', 'exists', 'content'],
  },
  permissions: [],
  requiredBindings: [],
  networkRequirements: [],
};

export function createAgentReadDocumentHandler(deps: AgentReadDocumentDeps): ToolHandler {
  return {
    manifest: AGENT_READ_DOCUMENT_MANIFEST,
    async execute(args: Record<string, unknown>, _context: ToolExecutionContext): Promise<unknown> {
      const documentType = args.documentType as string;
      const content = await deps.readDocument(documentType);
      return {
        documentType,
        exists: content !== null,
        content,
      };
    },
  };
}
