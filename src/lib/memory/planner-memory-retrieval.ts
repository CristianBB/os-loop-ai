import type { MemoryCategory } from '@/types';
import type { EmbeddingProvider } from '@/types/providers';
import type { MemoryEntryRepository } from '@/lib/db/repositories/interfaces';
import type { VectorSearchClient } from './memory-search-service';
import { searchMemories } from './memory-search-service';

export interface PlannerMemoryConfig {
  maxMemories: number;
  maxTokenBudget: number;
  minScore: number;
  categories: MemoryCategory[] | null;
}

export interface RetrievedMemory {
  content: string;
  category: MemoryCategory;
  score: number;
}

function defaultTokenEstimator(text: string): number {
  return Math.ceil(text.length / 4);
}

export async function retrieveMemoriesForPlanner(
  queryText: string,
  config: PlannerMemoryConfig,
  embeddingProvider: EmbeddingProvider,
  memoryRepo: MemoryEntryRepository,
  vectorClient: VectorSearchClient,
  tokenEstimator?: (text: string) => number,
): Promise<RetrievedMemory[]> {
  const estimate = tokenEstimator ?? defaultTokenEstimator;

  const searchResult = await searchMemories(
    {
      text: queryText,
      embedding: null,
      categories: config.categories,
      minConfidence: null,
      minImportance: null,
      tags: null,
      limit: config.maxMemories,
    },
    embeddingProvider,
    memoryRepo,
    vectorClient,
  );

  const results: RetrievedMemory[] = [];
  let tokensUsed = 0;

  for (let i = 0; i < searchResult.entries.length; i++) {
    const entry = searchResult.entries[i];
    const score = searchResult.scores[i];

    if (score < config.minScore) continue;

    const tokenCost = estimate(entry.content);
    if (tokensUsed + tokenCost > config.maxTokenBudget) break;

    tokensUsed += tokenCost;
    results.push({
      content: entry.content,
      category: entry.category,
      score,
    });
  }

  return results;
}
