import type { MemorySearchQuery, MemorySearchResult, MemoryEntry } from '@/types';
import type { EmbeddingProvider } from '@/types/providers';
import type { MemoryEntryRepository } from '@/lib/db/repositories/interfaces';

export interface VectorSearchClient {
  search(
    query: Float32Array,
    candidates: Array<{ id: string; vector: Float32Array }>,
    limit: number,
  ): Promise<Array<{ id: string; score: number }>>;
}

export async function searchMemories(
  query: MemorySearchQuery,
  embeddingProvider: EmbeddingProvider,
  memoryRepo: MemoryEntryRepository,
  vectorClient: VectorSearchClient,
): Promise<MemorySearchResult> {
  const queryVector = query.embedding ?? (await embeddingProvider.embed(query.text));

  const allEmbeddings = await memoryRepo.getAllEmbeddings();
  if (allEmbeddings.length === 0) {
    return { entries: [], scores: [] };
  }

  const candidates = allEmbeddings.map((e) => ({ id: e.id, vector: e.embedding }));

  // Overfetch to compensate for post-filtering
  const overfetchLimit = Math.min(allEmbeddings.length, query.limit * 3);
  const ranked = await vectorClient.search(queryVector, candidates, overfetchLimit);

  // Batch-fetch full entries for the ranked IDs
  const entryMap = new Map<string, MemoryEntry>();
  for (const r of ranked) {
    const entry = await memoryRepo.get(r.id);
    if (entry) entryMap.set(r.id, entry);
  }

  // Post-filter and collect
  const entries: MemoryEntry[] = [];
  const scores: number[] = [];

  for (const r of ranked) {
    if (entries.length >= query.limit) break;

    const entry = entryMap.get(r.id);
    if (!entry) continue;

    if (query.categories && !query.categories.includes(entry.category)) continue;
    if (query.minConfidence !== null && entry.confidence < query.minConfidence) continue;
    if (query.minImportance !== null && entry.importance < query.minImportance) continue;
    if (query.tags && !query.tags.some((t) => entry.tags.includes(t))) continue;

    entries.push(entry);
    scores.push(r.score);
  }

  return { entries, scores };
}
