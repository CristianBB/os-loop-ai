import { describe, it, expect } from 'vitest';
import { handleSearchMessage } from '@/lib/workers/vector-search.worker';
import type { VectorSearchRequest } from '@/lib/memory/vector-search-protocol';

describe('handleSearchMessage', () => {
  it('returns results sorted by similarity', () => {
    const request: VectorSearchRequest = {
      type: 'search',
      requestId: 'req-1',
      query: new Float32Array([1, 0, 0]),
      candidates: [
        { id: 'a', vector: new Float32Array([0, 1, 0]) },
        { id: 'b', vector: new Float32Array([1, 0, 0]) },
        { id: 'c', vector: new Float32Array([0.5, 0.5, 0]) },
      ],
      limit: 3,
    };
    const response = handleSearchMessage(request);
    expect(response.type).toBe('search_result');
    expect(response.requestId).toBe('req-1');
    expect(response.results[0].id).toBe('b');
    expect(response.results[0].score).toBeCloseTo(1.0, 5);
    expect(response.results[2].id).toBe('a');
    expect(response.results[2].score).toBeCloseTo(0.0, 5);
  });

  it('respects limit', () => {
    const request: VectorSearchRequest = {
      type: 'search',
      requestId: 'req-2',
      query: new Float32Array([1, 0]),
      candidates: [
        { id: 'a', vector: new Float32Array([1, 0]) },
        { id: 'b', vector: new Float32Array([0, 1]) },
        { id: 'c', vector: new Float32Array([0.5, 0.5]) },
      ],
      limit: 2,
    };
    const response = handleSearchMessage(request);
    expect(response.results).toHaveLength(2);
  });

  it('maps correct ids to scores', () => {
    const request: VectorSearchRequest = {
      type: 'search',
      requestId: 'req-3',
      query: new Float32Array([0, 1]),
      candidates: [
        { id: 'x', vector: new Float32Array([0, 1]) },
        { id: 'y', vector: new Float32Array([1, 0]) },
      ],
      limit: 2,
    };
    const response = handleSearchMessage(request);
    expect(response.results[0].id).toBe('x');
    expect(response.results[0].score).toBeCloseTo(1.0, 5);
    expect(response.results[1].id).toBe('y');
    expect(response.results[1].score).toBeCloseTo(0.0, 5);
  });

  it('returns empty results for empty candidates', () => {
    const request: VectorSearchRequest = {
      type: 'search',
      requestId: 'req-4',
      query: new Float32Array([1, 0, 0]),
      candidates: [],
      limit: 5,
    };
    const response = handleSearchMessage(request);
    expect(response.results).toEqual([]);
  });
});
