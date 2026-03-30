import type { LlmProvider, LlmProviderCapabilities } from '@/types';

export class ProviderRegistry {
  private providers = new Map<string, LlmProvider>();

  register(provider: LlmProvider): void {
    if (this.providers.has(provider.id)) {
      throw new Error(`Provider already registered: ${provider.id}`);
    }
    this.providers.set(provider.id, provider);
  }

  get(id: string): LlmProvider {
    const p = this.providers.get(id);
    if (!p) throw new Error(`Provider not found: ${id}`);
    return p;
  }

  tryGet(id: string): LlmProvider | undefined {
    return this.providers.get(id);
  }

  list(): ReadonlyArray<LlmProvider> {
    return [...this.providers.values()];
  }

  has(id: string): boolean {
    return this.providers.has(id);
  }

  supportsCapability(id: string, cap: keyof LlmProviderCapabilities): boolean {
    const p = this.get(id);
    const val = p.capabilities[cap];
    return val !== undefined && val !== false && val !== 0;
  }
}
