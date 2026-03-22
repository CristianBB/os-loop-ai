import type { EmbeddingProvider } from '@/types/providers';

export type EmbeddingProviderStatus = 'idle' | 'loading' | 'ready' | 'error';

interface PipelineOutput {
  data: Float32Array;
  dims: number[];
}

type PipelineFn = (texts: string | string[], options?: Record<string, unknown>) => Promise<PipelineOutput>;

export class BrowserTransformersEmbeddingProvider implements EmbeddingProvider {
  readonly model = 'Xenova/all-MiniLM-L6-v2';
  readonly dimensions = 384;

  private status: EmbeddingProviderStatus = 'idle';
  private pipelineFn: PipelineFn | null = null;
  private initPromise: Promise<void> | null = null;

  getStatus(): EmbeddingProviderStatus {
    return this.status;
  }

  async initialize(): Promise<void> {
    if (this.status === 'ready') return;
    if (this.initPromise) return this.initPromise;

    this.status = 'loading';
    this.initPromise = this.loadPipeline();

    try {
      await this.initPromise;
    } catch (err) {
      this.status = 'error';
      this.initPromise = null;
      throw err;
    }
  }

  async embed(text: string): Promise<Float32Array> {
    await this.initialize();
    const output = await this.pipelineFn!(text, { pooling: 'mean', normalize: true });
    return new Float32Array(output.data.slice(0, this.dimensions));
  }

  async embedBatch(texts: string[]): Promise<Float32Array[]> {
    await this.initialize();
    const output = await this.pipelineFn!(texts, { pooling: 'mean', normalize: true });
    const results: Float32Array[] = [];
    for (let i = 0; i < texts.length; i++) {
      const start = i * this.dimensions;
      results.push(new Float32Array(output.data.slice(start, start + this.dimensions)));
    }
    return results;
  }

  private async loadPipeline(): Promise<void> {
    const { pipeline } = await import('@xenova/transformers');
    this.pipelineFn = await pipeline('feature-extraction', this.model) as unknown as PipelineFn;
    this.status = 'ready';
  }
}
