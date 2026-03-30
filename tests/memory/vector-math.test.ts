import { describe, it, expect } from 'vitest';
import { cosineSimilarity, rankBySimilarity } from '@/lib/memory/vector-math';

describe('cosineSimilarity', () => {
  it('returns 1.0 for identical non-zero vectors', () => {
    const v = new Float32Array([1, 2, 3]);
    expect(cosineSimilarity(v, v)).toBeCloseTo(1.0, 5);
  });

  it('returns 0.0 when one vector is all zeros', () => {
    const a = new Float32Array([1, 2, 3]);
    const zero = new Float32Array([0, 0, 0]);
    expect(cosineSimilarity(a, zero)).toBe(0);
  });

  it('returns -1.0 for opposite vectors', () => {
    const a = new Float32Array([1, 0, 0]);
    const b = new Float32Array([-1, 0, 0]);
    expect(cosineSimilarity(a, b)).toBeCloseTo(-1.0, 5);
  });

  it('returns 0.0 for orthogonal vectors', () => {
    const a = new Float32Array([1, 0, 0]);
    const b = new Float32Array([0, 1, 0]);
    expect(cosineSimilarity(a, b)).toBeCloseTo(0.0, 5);
  });

  it('returns correct similarity for a known pair', () => {
    const a = new Float32Array([1, 2, 3]);
    const b = new Float32Array([4, 5, 6]);
    // dot = 4+10+18 = 32, |a| = sqrt(14), |b| = sqrt(77)
    // cosine = 32 / sqrt(14*77) = 32 / sqrt(1078) ≈ 0.9746
    expect(cosineSimilarity(a, b)).toBeCloseTo(0.9746, 3);
  });

  it('throws when vector lengths differ', () => {
    const a = new Float32Array([1, 2, 3]);
    const b = new Float32Array([1, 2]);
    expect(() => cosineSimilarity(a, b)).toThrow();
  });
});

describe('rankBySimilarity', () => {
  it('returns results sorted by descending score', () => {
    const query = new Float32Array([1, 0, 0]);
    const candidates = [
      new Float32Array([0, 1, 0]), // orthogonal → 0
      new Float32Array([1, 0, 0]), // identical → 1
      new Float32Array([0.5, 0.5, 0]), // partial
    ];
    const results = rankBySimilarity(query, candidates, 3);

    expect(results[0].index).toBe(1);
    expect(results[0].score).toBeCloseTo(1.0, 5);
    expect(results[1].index).toBe(2);
    expect(results[2].index).toBe(0);
    expect(results[2].score).toBeCloseTo(0.0, 5);
  });

  it('respects the limit parameter', () => {
    const query = new Float32Array([1, 0]);
    const candidates = [
      new Float32Array([1, 0]),
      new Float32Array([0, 1]),
      new Float32Array([0.5, 0.5]),
    ];
    const results = rankBySimilarity(query, candidates, 2);
    expect(results).toHaveLength(2);
  });

  it('returns empty array when candidates is empty', () => {
    const query = new Float32Array([1, 0, 0]);
    const results = rankBySimilarity(query, [], 5);
    expect(results).toEqual([]);
  });

  it('handles limit larger than candidates length', () => {
    const query = new Float32Array([1, 0]);
    const candidates = [new Float32Array([1, 0])];
    const results = rankBySimilarity(query, candidates, 100);
    expect(results).toHaveLength(1);
    expect(results[0].score).toBeCloseTo(1.0, 5);
  });
});
