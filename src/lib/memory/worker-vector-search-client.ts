import type { VectorSearchClient } from './memory-search-service';
import type { VectorSearchResponse, VectorWorkerMessage } from './vector-search-protocol';

let requestCounter = 0;

export class WorkerVectorSearchClient implements VectorSearchClient {
  private worker: Worker;

  constructor() {
    this.worker = new Worker(
      new URL('../workers/vector-search.worker.ts', import.meta.url),
      { type: 'module' },
    );
  }

  async search(
    query: Float32Array,
    candidates: Array<{ id: string; vector: Float32Array }>,
    limit: number,
  ): Promise<Array<{ id: string; score: number }>> {
    const requestId = `vs-${++requestCounter}-${Date.now()}`;

    return new Promise((resolve, reject) => {
      const handler = (event: MessageEvent<VectorSearchResponse>) => {
        if (event.data.requestId === requestId) {
          this.worker.removeEventListener('message', handler);
          this.worker.removeEventListener('error', errorHandler);
          resolve(event.data.results);
        }
      };

      const errorHandler = (event: ErrorEvent) => {
        this.worker.removeEventListener('message', handler);
        this.worker.removeEventListener('error', errorHandler);
        reject(new Error(`Vector search worker error: ${event.message}`));
      };

      this.worker.addEventListener('message', handler);
      this.worker.addEventListener('error', errorHandler);

      const message: VectorWorkerMessage = {
        type: 'search',
        requestId,
        query,
        candidates,
        limit,
      };
      this.worker.postMessage(message);
    });
  }

  terminate(): void {
    this.worker.terminate();
  }
}
