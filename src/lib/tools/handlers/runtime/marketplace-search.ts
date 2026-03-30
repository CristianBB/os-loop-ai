import type { ToolManifest, UUIDv7 } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';

export interface MarketplaceSearchDeps {
  search: (query: string, filters: Record<string, unknown> | null) => Promise<{
    resultCount: number;
    results: Array<{ sourceRepositoryId: string; skillSlug: string; title: string; shortDescription: string; sourceRepositoryUrl: string }>;
    sourcesSummary: Array<{ sourceId: string; sourceLabel: string; status: string; resultCount: number; errorMessage?: string }>;
  }>;
}

export const MARKETPLACE_SEARCH_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-000000000204' as UUIDv7,
  name: 'marketplace_search',
  description: 'Search the skill marketplace for existing skills that match a query. Always search before generating a local skill. IMPORTANT: Always use English search terms, even if the user writes in another language — all marketplace skills are published in English.',
  version: '1.0.0',
  inputSchema: {
    type: 'object',
    properties: {
      query: { type: 'string', description: 'Search query in English (translate user intent to English keywords)' },
      filters: { type: 'object', additionalProperties: true, description: 'Optional search filters' },
    },
    required: ['query'],
    additionalProperties: false,
  },
  outputSchema: {
    type: 'object',
    properties: {
      resultCount: { type: 'number' },
      results: { type: 'array' },
      sourcesSummary: { type: 'array' },
    },
    required: ['resultCount', 'results', 'sourcesSummary'],
  },
  permissions: [],
  requiredBindings: [],
  networkRequirements: [],
};

export function createMarketplaceSearchHandler(deps: MarketplaceSearchDeps): ToolHandler {
  return {
    manifest: MARKETPLACE_SEARCH_MANIFEST,
    async execute(args: Record<string, unknown>, _context: ToolExecutionContext): Promise<unknown> {
      const query = args.query as string;
      const filters = (args.filters as Record<string, unknown>) ?? null;
      return await deps.search(query, filters);
    },
  };
}
