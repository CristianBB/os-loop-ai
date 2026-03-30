import { describe, it, expect } from 'vitest';
import { ProviderRegistry } from '@/lib/providers/provider-registry';
import type { LlmProvider, LlmProviderCapabilities, LlmResponseChunk, LlmResponse, NormalizedMessage, ToolDefinition } from '@/types';

function makeFakeProvider(
  id: string,
  caps: Partial<LlmProviderCapabilities> = {},
): LlmProvider {
  return {
    id,
    name: `Test Provider ${id}`,
    capabilities: {
      streaming: true,
      functionCalling: true,
      structuredOutput: true,
      vision: false,
      maxContextTokens: 128000,
      ...caps,
    },
    async generateResponse(
      _systemPrompt: string,
      _messages: NormalizedMessage[],
      _tools: ToolDefinition[],
    ): Promise<LlmResponse> {
      return { textContent: 'hello', toolCalls: [], stopReason: 'end_turn' };
    },
    async generateStructuredResponse(): Promise<Record<string, unknown>> {
      return {};
    },
    async *generateResponseStream(
      _systemPrompt: string,
      _messages: NormalizedMessage[],
      _tools: ToolDefinition[],
    ): AsyncGenerator<LlmResponseChunk> {
      yield { type: 'text_delta', content: 'hello' };
      yield { type: 'done', stopReason: 'end_turn' };
    },
  };
}

describe('ProviderRegistry', () => {
  it('register stores a provider', () => {
    const registry = new ProviderRegistry();
    const provider = makeFakeProvider('test-1');
    registry.register(provider);
    expect(registry.has('test-1')).toBe(true);
  });

  it('get returns a registered provider by ID', () => {
    const registry = new ProviderRegistry();
    const provider = makeFakeProvider('test-1');
    registry.register(provider);
    expect(registry.get('test-1')).toBe(provider);
  });

  it('get throws for unknown ID', () => {
    const registry = new ProviderRegistry();
    expect(() => registry.get('nonexistent')).toThrow('Provider not found: nonexistent');
  });

  it('register throws on duplicate ID', () => {
    const registry = new ProviderRegistry();
    registry.register(makeFakeProvider('dup'));
    expect(() => registry.register(makeFakeProvider('dup'))).toThrow(
      'Provider already registered: dup',
    );
  });

  it('list returns all registered providers', () => {
    const registry = new ProviderRegistry();
    registry.register(makeFakeProvider('a'));
    registry.register(makeFakeProvider('b'));
    const list = registry.list();
    expect(list).toHaveLength(2);
    expect(list.map((p) => p.id).sort()).toEqual(['a', 'b']);
  });

  it('has returns false for unregistered ID', () => {
    const registry = new ProviderRegistry();
    expect(registry.has('nope')).toBe(false);
  });

  it('tryGet returns undefined for unknown ID', () => {
    const registry = new ProviderRegistry();
    expect(registry.tryGet('nope')).toBeUndefined();
  });

  it('supportsCapability returns true for boolean capability', () => {
    const registry = new ProviderRegistry();
    registry.register(makeFakeProvider('test', { streaming: true }));
    expect(registry.supportsCapability('test', 'streaming')).toBe(true);
  });

  it('supportsCapability returns false for disabled boolean capability', () => {
    const registry = new ProviderRegistry();
    registry.register(makeFakeProvider('test', { vision: false }));
    expect(registry.supportsCapability('test', 'vision')).toBe(false);
  });

  it('supportsCapability returns true for present voice capability object', () => {
    const registry = new ProviderRegistry();
    registry.register(
      makeFakeProvider('test', {
        voiceInput: {
          supportedFormats: ['audio/webm'],
          transcribe: async () => 'text',
        },
      }),
    );
    expect(registry.supportsCapability('test', 'voiceInput')).toBe(true);
  });

  it('supportsCapability returns false for absent voice capability', () => {
    const registry = new ProviderRegistry();
    registry.register(makeFakeProvider('test'));
    expect(registry.supportsCapability('test', 'voiceInput')).toBe(false);
  });
});
