import type { McpServerResourceDefinition } from '../core/mcp-server-types';
import type { MemorySearchDeps } from '@/lib/tools/handlers/runtime/memory-search';

export interface RecentMemoriesResourceDeps {
  search: MemorySearchDeps['search'];
}

function stripEmbeddings(results: Array<Record<string, unknown>>): Array<Record<string, unknown>> {
  return results.map(({ embedding: _embedding, ...rest }) => rest);
}

export function createRecentMemoriesResource(deps: RecentMemoriesResourceDeps): McpServerResourceDefinition {
  return {
    uri: 'memory://recent',
    name: 'Recent Memories',
    description: 'Most recent memories stored in OS Loop AI',
    mimeType: 'application/json',
    async handler() {
      const searchResult = await deps.search('', { limit: 20 });
      const sanitizedResults = stripEmbeddings(
        searchResult.results as unknown as Array<Record<string, unknown>>,
      );

      return {
        contents: [{
          uri: 'memory://recent',
          mimeType: 'application/json',
          text: JSON.stringify({ results: sanitizedResults, scores: searchResult.scores }),
        }],
      };
    },
  };
}
