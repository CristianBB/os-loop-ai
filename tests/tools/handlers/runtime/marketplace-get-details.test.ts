import { describe, it, expect } from 'vitest';
import {
  createMarketplaceGetDetailsHandler,
  MARKETPLACE_GET_DETAILS_MANIFEST,
} from '@/lib/tools/handlers/runtime/marketplace-get-details';
import { validateAgainstSchema } from '@/lib/tools/validate-schema';
import { validateManifest } from '@/lib/tools/validate-manifest';
import type { UUIDv7 } from '@/types';

const context = {
  runId: '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7,
  executionId: '01942e8f-8e3a-7000-8000-000000000002' as UUIDv7,
  policySet: null,
};

const sampleDetails = {
  title: 'Web Search Pro',
  description: 'Advanced web search with summarization',
  version: '2.1.0',
  author: 'OS Loop Team',
  capabilities: ['search', 'summarize'],
  compatibility: { status: 'compatible', warnings: [] },
  trust: { isOfficial: true, securityStatus: 'unaudited' },
  requiredPermissions: ['network'],
  requiredBindings: [],
};

describe('marketplace_get_details tool', () => {
  it('has a valid manifest', () => {
    const result = validateManifest(MARKETPLACE_GET_DETAILS_MANIFEST);
    expect(result.valid).toBe(true);
  });

  it('requires no permissions', () => {
    expect(MARKETPLACE_GET_DETAILS_MANIFEST.permissions).toHaveLength(0);
    expect(MARKETPLACE_GET_DETAILS_MANIFEST.networkRequirements).toHaveLength(0);
  });

  it('returns skill details from deps', async () => {
    const handler = createMarketplaceGetDetailsHandler({
      getDetails: async () => sampleDetails,
    });
    const result = (await handler.execute(
      { sourceRepositoryId: 'repo-1', skillSlug: 'web-search-pro' },
      context,
    )) as typeof sampleDetails;

    expect(result.title).toBe('Web Search Pro');
    expect(result.version).toBe('2.1.0');
    expect(result.trust.isOfficial).toBe(true);
    expect(result.capabilities).toEqual(['search', 'summarize']);
  });

  it('passes correct args to getDetails', async () => {
    let capturedArgs: [string, string] | null = null;
    const handler = createMarketplaceGetDetailsHandler({
      getDetails: async (sourceRepositoryId, skillSlug) => {
        capturedArgs = [sourceRepositoryId, skillSlug];
        return sampleDetails;
      },
    });

    await handler.execute(
      { sourceRepositoryId: 'repo-42', skillSlug: 'my-skill' },
      context,
    );

    expect(capturedArgs).toEqual(['repo-42', 'my-skill']);
  });

  it('returns details with warnings', async () => {
    const detailsWithWarnings = {
      ...sampleDetails,
      compatibility: { status: 'partial', warnings: ['Requires tool: code_exec'] },
    };
    const handler = createMarketplaceGetDetailsHandler({
      getDetails: async () => detailsWithWarnings,
    });
    const result = (await handler.execute(
      { sourceRepositoryId: 'repo-1', skillSlug: 'test' },
      context,
    )) as typeof detailsWithWarnings;

    expect(result.compatibility.status).toBe('partial');
    expect(result.compatibility.warnings).toContain('Requires tool: code_exec');
  });

  it('output validates against outputSchema', async () => {
    const handler = createMarketplaceGetDetailsHandler({
      getDetails: async () => sampleDetails,
    });
    const result = await handler.execute(
      { sourceRepositoryId: 'repo-1', skillSlug: 'web-search-pro' },
      context,
    );
    const validation = validateAgainstSchema(result, MARKETPLACE_GET_DETAILS_MANIFEST.outputSchema);
    expect(validation.valid).toBe(true);
  });
});
