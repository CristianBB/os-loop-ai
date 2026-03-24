import type { ToolManifest, UUIDv7 } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';

export interface MarketplaceSkillDetails {
  title: string;
  description: string;
  version: string;
  author: string;
  capabilities: string[];
  compatibility: { status: string; warnings: string[] };
  trust: { isOfficial: boolean; securityStatus: string };
  requiredPermissions: string[];
  requiredBindings: string[];
}

export interface MarketplaceGetDetailsDeps {
  getDetails: (sourceRepositoryId: string, skillSlug: string) => Promise<MarketplaceSkillDetails>;
}

export const MARKETPLACE_GET_DETAILS_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-000000000213' as UUIDv7,
  name: 'marketplace_get_details',
  description:
    'Get detailed information about a specific marketplace skill before installing. Use after marketplace_search to inspect a skill.',
  version: '1.0.0',
  inputSchema: {
    type: 'object',
    properties: {
      sourceRepositoryId: {
        type: 'string',
        description: 'Source repository ID from marketplace_search results',
      },
      skillSlug: {
        type: 'string',
        description: 'Skill slug identifier from marketplace_search results',
      },
    },
    required: ['sourceRepositoryId', 'skillSlug'],
    additionalProperties: false,
  },
  outputSchema: {
    type: 'object',
    properties: {
      title: { type: 'string' },
      description: { type: 'string' },
      version: { type: 'string' },
      author: { type: 'string' },
      capabilities: { type: 'array', items: { type: 'string' } },
      compatibility: {
        type: 'object',
        properties: {
          status: { type: 'string' },
          warnings: { type: 'array', items: { type: 'string' } },
        },
        required: ['status', 'warnings'],
      },
      trust: {
        type: 'object',
        properties: {
          isOfficial: { type: 'boolean' },
          securityStatus: { type: 'string' },
        },
        required: ['isOfficial', 'securityStatus'],
      },
      requiredPermissions: { type: 'array', items: { type: 'string' } },
      requiredBindings: { type: 'array', items: { type: 'string' } },
    },
    required: [
      'title',
      'description',
      'version',
      'author',
      'capabilities',
      'compatibility',
      'trust',
      'requiredPermissions',
      'requiredBindings',
    ],
  },
  permissions: [],
  requiredBindings: [],
  networkRequirements: [],
};

export function createMarketplaceGetDetailsHandler(deps: MarketplaceGetDetailsDeps): ToolHandler {
  return {
    manifest: MARKETPLACE_GET_DETAILS_MANIFEST,
    async execute(args: Record<string, unknown>, _context: ToolExecutionContext): Promise<unknown> {
      const sourceRepositoryId = args.sourceRepositoryId as string;
      const skillSlug = args.skillSlug as string;
      return await deps.getDetails(sourceRepositoryId, skillSlug);
    },
  };
}
