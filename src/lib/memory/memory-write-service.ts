import type {
  MemoryEntry,
  MemoryCandidateExtraction,
  MemorySourceRef,
  UUIDv7,
  IsoDateString,
} from '@/types';
import type { EmbeddingProvider } from '@/types/providers';
import type { MemoryEntryRepository } from '@/lib/db/repositories/interfaces';
import { cosineSimilarity } from './vector-math';

const DEDUP_SIMILARITY_THRESHOLD = 0.85;

/** Categories that allow at most one entry — always update instead of creating duplicates. */
const SINGLETON_CATEGORIES = new Set<string>([]);

export async function acceptAndPersistMemory(
  candidate: MemoryCandidateExtraction,
  agentId: UUIDv7,
  embeddingProvider: EmbeddingProvider,
  memoryRepo: MemoryEntryRepository,
  idGen: () => UUIDv7,
  tsGen: () => IsoDateString,
): Promise<MemoryEntry> {
  const embedding = await embeddingProvider.embed(candidate.content);
  const now = tsGen();

  const sourceRef: MemorySourceRef = {
    sessionId: candidate.sessionId,
    messageId: candidate.messageId,
    checkpointId: null,
    extractionMethod: candidate.category === 'checkpoint' ? 'compaction' : 'conversation',
  };

  // Singleton categories always update the existing entry; others use similarity dedup
  const existing = SINGLETON_CATEGORIES.has(candidate.category)
    ? await findFirstInCategory(memoryRepo, candidate.category)
    : await findSimilarInCategory(memoryRepo, candidate.category, embedding);

  if (existing) {
    // Update the existing entry instead of creating a duplicate
    existing.content = candidate.content;
    existing.embedding = embedding;
    existing.confidence = Math.max(existing.confidence, candidate.confidence);
    existing.importance = Math.max(existing.importance, candidate.importance);
    existing.sourceRefs = [...existing.sourceRefs, sourceRef];
    (existing as { updatedAt: IsoDateString }).updatedAt = now;
    await memoryRepo.put(existing);
    return existing;
  }

  const entry: MemoryEntry = {
    id: idGen(),
    agentId,
    title: null,
    category: candidate.category,
    content: candidate.content,
    embedding,
    confidence: candidate.confidence,
    importance: candidate.importance,
    sensitivity: 'normal',
    sourceSessionId: candidate.sessionId,
    sourceMessageId: candidate.messageId,
    sourceRefs: [sourceRef],
    tags: [],
    accessCount: 0,
    lastAccessedAt: null,
    createdAt: now,
    updatedAt: now,
  };

  await memoryRepo.put(entry);
  return entry;
}

async function findFirstInCategory(
  memoryRepo: MemoryEntryRepository,
  category: MemoryCandidateExtraction['category'],
): Promise<MemoryEntry | null> {
  const entries = await memoryRepo.getByCategory(category);
  return entries[0] ?? null;
}

async function findSimilarInCategory(
  memoryRepo: MemoryEntryRepository,
  category: MemoryCandidateExtraction['category'],
  embedding: Float32Array,
): Promise<MemoryEntry | null> {
  const entries = await memoryRepo.getByCategory(category);
  if (entries.length === 0) return null;

  let bestMatch: MemoryEntry | null = null;
  let bestScore = -1;

  for (const entry of entries) {
    if (entry.embedding.length !== embedding.length) continue;
    const score = cosineSimilarity(entry.embedding, embedding);
    if (score > bestScore) {
      bestScore = score;
      bestMatch = entry;
    }
  }

  if (bestScore >= DEDUP_SIMILARITY_THRESHOLD && bestMatch) {
    return bestMatch;
  }

  return null;
}
