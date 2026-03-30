import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockPipelineFn = vi.fn();

vi.mock('@xenova/transformers', () => ({
  pipeline: vi.fn().mockImplementation(async () => mockPipelineFn),
}));

import {
  BrowserTransformersEmbeddingProvider,
} from '@/lib/memory/browser-transformers-embedding-provider';

function makeTensorResult(dims: number, batchSize = 1): { data: Float32Array; dims: number[] } {
  return {
    data: new Float32Array(dims * batchSize).fill(0.42),
    dims: batchSize > 1 ? [batchSize, dims] : [1, dims],
  };
}

describe('BrowserTransformersEmbeddingProvider', () => {
  let provider: BrowserTransformersEmbeddingProvider;

  beforeEach(() => {
    vi.clearAllMocks();
    mockPipelineFn.mockResolvedValue(makeTensorResult(384));
    provider = new BrowserTransformersEmbeddingProvider();
  });

  it('starts in idle status', () => {
    expect(provider.getStatus()).toBe('idle');
  });

  it('transitions to loading then ready on initialize', async () => {
    const promise = provider.initialize();
    expect(provider.getStatus()).toBe('loading');
    await promise;
    expect(provider.getStatus()).toBe('ready');
  });

  it('embed returns Float32Array with correct dimensions', async () => {
    const result = await provider.embed('hello world');
    expect(result).toBeInstanceOf(Float32Array);
    expect(result.length).toBe(384);
  });

  it('embedBatch returns array of Float32Array with correct dimensions', async () => {
    mockPipelineFn.mockResolvedValue(makeTensorResult(384, 2));
    const results = await provider.embedBatch(['hello', 'world']);
    expect(results).toHaveLength(2);
    expect(results[0]).toBeInstanceOf(Float32Array);
    expect(results[0].length).toBe(384);
    expect(results[1]).toBeInstanceOf(Float32Array);
    expect(results[1].length).toBe(384);
  });

  it('reuses pipeline on subsequent calls (load once)', async () => {
    const { pipeline } = await import('@xenova/transformers');
    await provider.embed('first');
    await provider.embed('second');
    expect(pipeline).toHaveBeenCalledTimes(1);
  });

  it('concurrent initialize calls share the same promise', async () => {
    const { pipeline } = await import('@xenova/transformers');
    const p1 = provider.initialize();
    const p2 = provider.initialize();
    await Promise.all([p1, p2]);
    expect(pipeline).toHaveBeenCalledTimes(1);
  });

  it('transitions to error status when pipeline loading fails', async () => {
    const { pipeline } = await import('@xenova/transformers');
    (pipeline as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error('WASM load failed'));
    const errorProvider = new BrowserTransformersEmbeddingProvider();
    await expect(errorProvider.initialize()).rejects.toThrow('WASM load failed');
    expect(errorProvider.getStatus()).toBe('error');
  });

  it('embed throws if model fails to load', async () => {
    const { pipeline } = await import('@xenova/transformers');
    (pipeline as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error('Network error'));
    const errorProvider = new BrowserTransformersEmbeddingProvider();
    await expect(errorProvider.embed('test')).rejects.toThrow('Network error');
  });
});
