import type {
  MemoryEntry,
  MemoryCandidateExtraction,
  MemorySourceRef,
  UUIDv7,
  IsoDateString,
} from '@/types';
import type { EmbeddingProvider } from '@/types/providers';
import type { MemoryEntryRepository } from '@/lib/db/repositories/interfaces';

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
