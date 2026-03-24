import type { ToolManifest, UUIDv7 } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';

export interface MemorySearchResult {
  id: string;
  category: string;
  content: string;
  confidence: number;
  importance: number;
  tags: string[];
  createdAt: string;
}

export interface MemorySearchDeps {
  search: (
    query: string,
    options: { categories?: string[]; tags?: string[]; limit?: number },
  ) => Promise<{ results: MemorySearchResult[]; scores: number[] }>;
}

export const MEMORY_SEARCH_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-000000000212' as UUIDv7,
  name: 'memory_search',
  description:
    'Search stored memories using semantic similarity. Returns relevant memories ranked by relevance score. Use this to recall past interactions, learned facts, or contextual notes.',
  version: '1.0.0',
  inputSchema: {
    type: 'object',
    properties: {
      query: {
        type: 'string',
        description: 'Natural language search query',
      },
      categories: {
        type: 'array',
        items: {
          type: 'string',
          enum: ['episodic', 'semantic', 'user', 'checkpoint'],
        },
        description: 'Filter by memory categories',
      },
      tags: {
        type: 'array',
        items: { type: 'string' },
        description: 'Filter by tags',
      },
      limit: {
        type: 'number',
        description: 'Maximum number of results (default: 10)',
      },
    },
    required: ['query'],
    additionalProperties: false,
  },
  outputSchema: {
    type: 'object',
    properties: {
      results: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            category: { type: 'string' },
            content: { type: 'string' },
            confidence: { type: 'number' },
            importance: { type: 'number' },
            tags: { type: 'array', items: { type: 'string' } },
            createdAt: { type: 'string' },
          },
          required: ['id', 'category', 'content', 'confidence', 'importance', 'tags', 'createdAt'],
        },
      },
      scores: {
        type: 'array',
        items: { type: 'number' },
      },
    },
    required: ['results', 'scores'],
  },
  permissions: [],
  requiredBindings: [],
  networkRequirements: [],
};

export function createMemorySearchHandler(deps: MemorySearchDeps): ToolHandler {
  return {
    manifest: MEMORY_SEARCH_MANIFEST,
    async execute(args: Record<string, unknown>, _context: ToolExecutionContext): Promise<unknown> {
      const query = args.query as string;
      const categories = args.categories as string[] | undefined;
      const tags = args.tags as string[] | undefined;
      const limit = args.limit as number | undefined;

      return await deps.search(query, { categories, tags, limit });
    },
  };
}
