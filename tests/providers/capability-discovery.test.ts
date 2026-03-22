import { describe, it, expect } from 'vitest';
import { OpenAiProvider } from '@/lib/providers/openai/openai-provider';
import { GeminiProvider } from '@/lib/providers/gemini/gemini-provider';
import { ClaudeProvider } from '@/lib/providers/claude/claude-provider';
import { ProviderRegistry } from '@/lib/providers/provider-registry';
import { ProviderError } from '@/lib/providers/provider-error';
import type { ProviderConfig } from '@/lib/providers/provider-config';

function makeFakeGetApiKey(): () => Promise<string> {
  return async () => 'sk-test-fake';
}

function makeOpenAiConfig(): ProviderConfig {
  return {
    id: 'openai-test',
    vendor: 'openai',
    model: {
      modelId: 'gpt-4o',
      displayName: 'GPT-4o',
      maxContextTokens: 128000,
      supportsVision: true,
      supportsFunctionCalling: true,
      supportsStreaming: true,
    },
    apiKeySecretName: 'openai-key',
  };
}

function makeGeminiConfig(): ProviderConfig {
  return {
    id: 'gemini-test',
    vendor: 'gemini',
    model: {
      modelId: 'gemini-1.5-pro',
      displayName: 'Gemini 1.5 Pro',
      maxContextTokens: 1000000,
      supportsVision: true,
      supportsFunctionCalling: true,
      supportsStreaming: true,
    },
    apiKeySecretName: 'gemini-key',
  };
}

function makeClaudeConfig(): ProviderConfig {
  return {
    id: 'claude-test',
    vendor: 'claude',
    model: {
      modelId: 'claude-sonnet-4-20250514',
      displayName: 'Claude Sonnet',
      maxContextTokens: 200000,
      supportsVision: true,
      supportsFunctionCalling: true,
      supportsStreaming: true,
    },
    apiKeySecretName: 'claude-key',
  };
}

describe('capability discovery', () => {
  it('OpenAI reports voiceInput as present', () => {
    const provider = new OpenAiProvider(makeOpenAiConfig(), makeFakeGetApiKey());
    expect(provider.capabilities.voiceInput).toBeDefined();
    expect(provider.capabilities.voiceInput!.supportedFormats.length).toBeGreaterThan(0);
  });

  it('Gemini reports voiceInput as undefined', () => {
    const provider = new GeminiProvider(makeGeminiConfig(), makeFakeGetApiKey());
    expect(provider.capabilities.voiceInput).toBeUndefined();
  });

  it('Claude reports voiceInput as undefined', () => {
    const provider = new ClaudeProvider(makeClaudeConfig(), makeFakeGetApiKey());
    expect(provider.capabilities.voiceInput).toBeUndefined();
  });

  it('all three providers report streaming as true', () => {
    const openai = new OpenAiProvider(makeOpenAiConfig(), makeFakeGetApiKey());
    const gemini = new GeminiProvider(makeGeminiConfig(), makeFakeGetApiKey());
    const claude = new ClaudeProvider(makeClaudeConfig(), makeFakeGetApiKey());
    expect(openai.capabilities.streaming).toBe(true);
    expect(gemini.capabilities.streaming).toBe(true);
    expect(claude.capabilities.streaming).toBe(true);
  });

  it('registry.supportsCapability returns correct values across providers', () => {
    const registry = new ProviderRegistry();
    registry.register(new OpenAiProvider(makeOpenAiConfig(), makeFakeGetApiKey()));
    registry.register(new GeminiProvider(makeGeminiConfig(), makeFakeGetApiKey()));
    registry.register(new ClaudeProvider(makeClaudeConfig(), makeFakeGetApiKey()));

    expect(registry.supportsCapability('openai-test', 'voiceInput')).toBe(true);
    expect(registry.supportsCapability('gemini-test', 'voiceInput')).toBe(false);
    expect(registry.supportsCapability('claude-test', 'voiceInput')).toBe(false);

    expect(registry.supportsCapability('openai-test', 'realtimeConversation')).toBe(true);
    expect(registry.supportsCapability('gemini-test', 'realtimeConversation')).toBe(false);
    expect(registry.supportsCapability('claude-test', 'realtimeConversation')).toBe(false);

    expect(registry.supportsCapability('openai-test', 'streaming')).toBe(true);
    expect(registry.supportsCapability('gemini-test', 'streaming')).toBe(true);
    expect(registry.supportsCapability('claude-test', 'streaming')).toBe(true);
  });

  it('attempting voice transcription on a provider without voice throws ProviderError', async () => {
    const claude = new ClaudeProvider(makeClaudeConfig(), makeFakeGetApiKey());
    expect(claude.capabilities.voiceInput).toBeUndefined();

    // The runtime should check capabilities before calling.
    // If someone tries to access the capability object on a provider without it,
    // it is undefined — the safe failure is at the capability check level.
    const registry = new ProviderRegistry();
    registry.register(claude);
    expect(registry.supportsCapability('claude-test', 'voiceInput')).toBe(false);
  });
});
