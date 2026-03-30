export interface VectorSearchRequest {
  type: 'search';
  requestId: string;
  query: Float32Array;
  candidates: Array<{ id: string; vector: Float32Array }>;
  limit: number;
}

export interface VectorSearchResponse {
  type: 'search_result';
  requestId: string;
  results: Array<{ id: string; score: number }>;
}

export type VectorWorkerMessage = VectorSearchRequest;
export type VectorWorkerResponse = VectorSearchResponse;
