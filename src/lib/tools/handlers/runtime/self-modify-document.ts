import type { ToolManifest, UUIDv7, AgentDocumentType } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';
import { validateDocumentPatch } from '@/lib/runtime/document-patch-validator';

export interface SelfModifyDocumentDeps {
  applyPatch: (documentType: string, patch: Record<string, unknown>) => Promise<{ newVersion: number }>;
}

export const SELF_MODIFY_DOCUMENT_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-000000000201' as UUIDv7,
  name: 'self_modify_document',
  description:
    'Update an agent document. Use this for ANY user info (name, preferences, expertise), agent identity (name, bio), personality, tone, or policy changes. The patch is merged into the existing document — include only fields to add or update.',
  version: '1.0.0',
  inputSchema: {
    type: 'object',
    properties: {
      documentType: {
        type: 'string',
        enum: ['user_model', 'agent_profile', 'identity_definition', 'soul_definition', 'policy_set', 'agent_settings'],
        description: 'Which agent document to modify',
      },
      patch: {
        type: 'object',
        additionalProperties: true,
        description: 'Fields to merge into the document.',
      },
    },
    required: ['documentType', 'patch'],
    additionalProperties: false,
  },
  outputSchema: {
    type: 'object',
    properties: {
      documentType: { type: 'string' },
      newVersion: { type: 'number' },
    },
    required: ['documentType', 'newVersion'],
  },
  permissions: [],
  requiredBindings: [],
  networkRequirements: [],
};

export function createSelfModifyDocumentHandler(
  deps: SelfModifyDocumentDeps,
): ToolHandler {
  return {
    manifest: SELF_MODIFY_DOCUMENT_MANIFEST,
    async execute(args: Record<string, unknown>, _context: ToolExecutionContext): Promise<unknown> {
      const documentType = args.documentType as AgentDocumentType;
      const patch = args.patch as Record<string, unknown>;

      // Validate the patch against document rules
      const validation = validateDocumentPatch(documentType, patch, 'agent');
      if (!validation.valid) {
        throw new Error(
          `Patch validation failed for ${documentType}: ${validation.forbiddenFields.join(', ')} — ${validation.reason}`,
        );
      }

      const result = await deps.applyPatch(documentType, patch);
      return { documentType, newVersion: result.newVersion };
    },
  };
}
