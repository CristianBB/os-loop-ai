import type { McpServerToolDefinition } from '../core/mcp-server-types';
import type { MemorySearchDeps } from '@/lib/tools/handlers/runtime/memory-search';

export interface SearchMemoryToolDeps {
  search: MemorySearchDeps['search'];
}

function stripEmbeddings(results: Array<Record<string, unknown>>): Array<Record<string, unknown>> {
  return results.map(({ embedding: _embedding, ...rest }) => rest);
}

export function createSearchMemoryTool(deps: SearchMemoryToolDeps): McpServerToolDefinition {
  return {
    name: 'osloop.search_memory',
    description:
      'Search OS Loop AI stored memories using semantic similarity. Returns relevant memories ranked by relevance score.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Natural language search query' },
        categories: {
          type: 'array',
          items: { type: 'string', enum: ['episodic', 'semantic', 'user', 'checkpoint'] },
          description: 'Filter by memory categories',
        },
        tags: {
          type: 'array',
          items: { type: 'string' },
          description: 'Filter by tags',
        },
        limit: { type: 'number', description: 'Maximum number of results (default: 10)' },
      },
      required: ['query'],
      additionalProperties: false,
    },
    async handler(args) {
      const query = args.query as string;
      const categories = args.categories as string[] | undefined;
      const tags = args.tags as string[] | undefined;
      const limit = args.limit as number | undefined;

      try {
        const searchResult = await deps.search(query, { categories, tags, limit });
        const sanitizedResults = stripEmbeddings(
          searchResult.results as unknown as Array<Record<string, unknown>>,
        );

        return {
          content: [{
            type: 'text',
            text: JSON.stringify({ results: sanitizedResults, scores: searchResult.scores }),
          }],
        };
      } catch (err) {
        const errorMsg = err instanceof Error ? err.message : String(err);
        return {
          content: [{ type: 'text', text: errorMsg }],
          isError: true,
        };
      }
    },
  };
}
