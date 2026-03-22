import type { IsoDateString, UUIDv7, Timestamped } from './common';

export type MemoryCategory = 'episodic' | 'semantic' | 'user' | 'checkpoint';
export type MemorySensitivity = 'normal' | 'sensitive' | 'restricted';

/**
 * A single memory entry stored in IndexedDB.
 * `embedding` is a Float32Array (384 dimensions) — requires Array.from() for JSON serialization
 * and new Float32Array() for deserialization.
 */
export interface MemoryEntry extends Timestamped {
  readonly id: UUIDv7;
  agentId: UUIDv7;
  title: string | null;
  category: MemoryCategory;
  content: string;
  embedding: Float32Array;
  confidence: number;
  importance: number;
  sensitivity: MemorySensitivity;
  sourceSessionId: UUIDv7 | null;
  sourceMessageId: UUIDv7 | null;
  sourceRefs: MemorySourceRef[];
  tags: string[];
  accessCount: number;
  lastAccessedAt: IsoDateString | null;
}

export type ExtractionMethod = 'conversation' | 'compaction' | 'agent_learning';

export interface MemorySourceRef {
  sessionId: UUIDv7 | null;
  messageId: UUIDv7 | null;
  checkpointId: UUIDv7 | null;
  extractionMethod: ExtractionMethod;
}

export interface MemorySearchQuery {
  text: string;
  embedding: Float32Array | null;
  categories: MemoryCategory[] | null;
  minConfidence: number | null;
  minImportance: number | null;
  tags: string[] | null;
  limit: number;
}

export interface MemorySearchResult {
  entries: MemoryEntry[];
  scores: number[];
}

export interface MemoryCandidateExtraction {
  sessionId: UUIDv7;
  messageId: UUIDv7;
  category: MemoryCategory;
  content: string;
  confidence: number;
  importance: number;
}
