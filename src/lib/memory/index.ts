export { cosineSimilarity, rankBySimilarity } from './vector-math';
export {
  BrowserTransformersEmbeddingProvider,
  type EmbeddingProviderStatus,
} from './browser-transformers-embedding-provider';
export { searchMemories, type VectorSearchClient } from './memory-search-service';
export { WorkerVectorSearchClient } from './worker-vector-search-client';
export {
  extractCandidate,
  extractCandidatesFromCheckpoint,
  shouldAcceptCandidate,
  type CandidateExtractionConfig,
  type AcceptancePolicy,
} from './memory-candidate-service';
export {
  retrieveMemoriesForPlanner,
  type PlannerMemoryConfig,
  type RetrievedMemory,
} from './planner-memory-retrieval';
export { acceptAndPersistMemory } from './memory-write-service';
export type {
  VectorSearchRequest,
  VectorSearchResponse,
  VectorWorkerMessage,
  VectorWorkerResponse,
} from './vector-search-protocol';
