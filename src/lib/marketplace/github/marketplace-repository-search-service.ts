import type { RepositorySkillEntry } from '@/types/marketplace-repository';

export interface RepositorySearchIndex {
  sourceId: string;
  sourceUrl: string;
  entries: RepositorySkillEntry[];
}

export interface RepositorySearchOptions {
  page?: number;
  pageSize?: number;
  tags?: string[];
}

export interface RepositorySearchResultEntry extends RepositorySkillEntry {
  sourceId: string;
  sourceUrl: string;
}

export interface RepositorySearchResult {
  results: RepositorySearchResultEntry[];
  totalCount: number;
}

export function searchRepositoryIndices(
  indices: RepositorySearchIndex[],
  query: string,
  options: RepositorySearchOptions = {},
): RepositorySearchResult {
  const { page = 1, pageSize = 20, tags } = options;
  const lowerQuery = query.toLowerCase();

  const allMatches: RepositorySearchResultEntry[] = [];

  for (const index of indices) {
    for (const entry of index.entries) {
      const nameMatch = lowerQuery === '' || entry.name.toLowerCase().includes(lowerQuery);
      const descMatch = lowerQuery === '' || entry.description.toLowerCase().includes(lowerQuery);

      if (!nameMatch && !descMatch) {
        continue;
      }

      if (tags && tags.length > 0) {
        const hasTag = tags.some((t) => entry.tags.includes(t));
        if (!hasTag) {
          continue;
        }
      }

      allMatches.push({
        ...entry,
        sourceId: index.sourceId,
        sourceUrl: index.sourceUrl,
      });
    }
  }

  // Sort: exact name match first, then name-contains, then description-only
  if (lowerQuery) {
    allMatches.sort((a, b) => {
      const aExact = a.name.toLowerCase() === lowerQuery ? 0 : 1;
      const bExact = b.name.toLowerCase() === lowerQuery ? 0 : 1;
      if (aExact !== bExact) return aExact - bExact;

      const aNameMatch = a.name.toLowerCase().includes(lowerQuery) ? 0 : 1;
      const bNameMatch = b.name.toLowerCase().includes(lowerQuery) ? 0 : 1;
      return aNameMatch - bNameMatch;
    });
  }

  const totalCount = allMatches.length;
  const start = (page - 1) * pageSize;
  const paged = allMatches.slice(start, start + pageSize);

  return { results: paged, totalCount };
}
