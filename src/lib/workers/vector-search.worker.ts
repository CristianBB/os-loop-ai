import { rankBySimilarity } from '../memory/vector-math';
import type {
  VectorSearchRequest,
  VectorSearchResponse,
  VectorWorkerMessage,
} from '../memory/vector-search-protocol';

export function handleSearchMessage(msg: VectorSearchRequest): VectorSearchResponse {
  const vectors = msg.candidates.map((c) => c.vector);
  const ranked = rankBySimilarity(msg.query, vectors, msg.limit);
  const results = ranked.map((r) => ({
    id: msg.candidates[r.index].id,
    score: r.score,
  }));
  return { type: 'search_result', requestId: msg.requestId, results };
}

if (typeof self !== 'undefined' && typeof self.onmessage !== 'undefined') {
  self.onmessage = (event: MessageEvent<VectorWorkerMessage>) => {
    if (event.data.type === 'search') {
      const response = handleSearchMessage(event.data);
      self.postMessage(response);
    }
  };
}
