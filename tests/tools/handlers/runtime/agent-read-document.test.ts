import { describe, it, expect } from 'vitest';
import {
  createAgentReadDocumentHandler,
  AGENT_READ_DOCUMENT_MANIFEST,
} from '@/lib/tools/handlers/runtime/agent-read-document';
import { validateAgainstSchema } from '@/lib/tools/validate-schema';
import { validateManifest } from '@/lib/tools/validate-manifest';
import type { UUIDv7 } from '@/types';

const context = {
  runId: '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7,
  executionId: '01942e8f-8e3a-7000-8000-000000000002' as UUIDv7,
  policySet: null,
};

describe('agent_read_document tool', () => {
  it('has a valid manifest', () => {
    const result = validateManifest(AGENT_READ_DOCUMENT_MANIFEST);
    expect(result.valid).toBe(true);
  });

  it('requires no permissions', () => {
    expect(AGENT_READ_DOCUMENT_MANIFEST.permissions).toHaveLength(0);
    expect(AGENT_READ_DOCUMENT_MANIFEST.networkRequirements).toHaveLength(0);
  });

  it('does not allow reading boot_definition or bootstrap_definition', () => {
    const enumValues = (AGENT_READ_DOCUMENT_MANIFEST.inputSchema as Record<string, unknown>)
      .properties as Record<string, Record<string, unknown>>;
    const allowed = enumValues.documentType.enum as string[];
    expect(allowed).not.toContain('boot_definition');
    expect(allowed).not.toContain('bootstrap_definition');
  });

  it('returns document content when it exists', async () => {
    const handler = createAgentReadDocumentHandler({
      readDocument: async (docType) => {
        if (docType === 'user_model') {
          return { preferences: { theme: 'dark' }, context: { name: 'Cristian' } };
        }
        return null;
      },
    });

    const result = (await handler.execute({ documentType: 'user_model' }, context)) as {
      documentType: string;
      exists: boolean;
      content: Record<string, unknown> | null;
    };

    expect(result.documentType).toBe('user_model');
    expect(result.exists).toBe(true);
    expect(result.content).toEqual({ preferences: { theme: 'dark' }, context: { name: 'Cristian' } });
  });

  it('returns exists: false when document is null', async () => {
    const handler = createAgentReadDocumentHandler({
      readDocument: async () => null,
    });

    const result = (await handler.execute({ documentType: 'identity_definition' }, context)) as {
      documentType: string;
      exists: boolean;
      content: null;
    };

    expect(result.documentType).toBe('identity_definition');
    expect(result.exists).toBe(false);
    expect(result.content).toBeNull();
  });

  it('output validates against outputSchema when document exists', async () => {
    const handler = createAgentReadDocumentHandler({
      readDocument: async () => ({ traits: ['curious'], roleDefinition: 'assistant' }),
    });
    const result = await handler.execute({ documentType: 'identity_definition' }, context);
    const validation = validateAgainstSchema(result, AGENT_READ_DOCUMENT_MANIFEST.outputSchema);
    expect(validation.valid).toBe(true);
  });

  it('output validates against outputSchema when document does not exist', async () => {
    const handler = createAgentReadDocumentHandler({
      readDocument: async () => null,
    });
    const result = await handler.execute({ documentType: 'soul_definition' }, context);
    const validation = validateAgainstSchema(result, AGENT_READ_DOCUMENT_MANIFEST.outputSchema);
    expect(validation.valid).toBe(true);
  });
});
