import type { ToolManifest, UUIDv7 } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';
import type { SkillSearchResult } from '@/lib/skills/skill-search-service';

export interface SkillSearchInstalledDeps {
  search: (query: string, limit: number) => Promise<SkillSearchResult>;
}

export const SKILL_SEARCH_INSTALLED_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-000000000215' as UUIDv7,
  name: 'skill_search_installed',
  description:
    'Search installed skills by query. Returns matching skills ranked by relevance with their inputSchema so you know exactly what arguments to pass to skill_execute. Use this to find specific skills when you know what capability you need. Always use English search terms — skill metadata is in English.',
  version: '1.0.0',
  inputSchema: {
    type: 'object',
    properties: {
      query: { type: 'string', description: 'Search query in English — skill name, capability, or natural-language description of what you need (translate user intent to English)' },
      limit: { type: 'number', description: 'Max results to return (default 5)', minimum: 1, maximum: 20 },
    },
    required: ['query'],
    additionalProperties: false,
  },
  outputSchema: {
    type: 'object',
    properties: {
      skills: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            name: { type: 'string' },
            slug: { type: 'string' },
            description: { type: 'string' },
            capabilities: { type: 'array', items: { type: 'string' } },
            inputSchema: { type: 'object', additionalProperties: true },
            hasViews: { type: 'boolean' },
            workspaceSupport: { type: 'string' },
            executionMode: { type: 'string' },
            bridgeRequirement: { type: 'string' },
            score: { type: 'number' },
          },
          required: ['id', 'name', 'slug', 'description', 'capabilities', 'inputSchema', 'hasViews', 'workspaceSupport', 'executionMode', 'bridgeRequirement', 'score'],
        },
      },
    },
    required: ['skills'],
  },
  permissions: [],
  requiredBindings: [],
  networkRequirements: [],
};

export function createSkillSearchInstalledHandler(deps: SkillSearchInstalledDeps): ToolHandler {
  return {
    manifest: SKILL_SEARCH_INSTALLED_MANIFEST,
    async execute(args: Record<string, unknown>, _context: ToolExecutionContext): Promise<unknown> {
      const query = args.query as string;
      const limit = (args.limit as number) ?? 5;
      return await deps.search(query, limit);
    },
  };
}
