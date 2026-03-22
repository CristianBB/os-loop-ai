import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { GeminiProvider } from '@/lib/providers/gemini/gemini-provider';
import { ProviderError } from '@/lib/providers/provider-error';
import type { ProviderConfig } from '@/lib/providers/provider-config';
import {
  makePlannerContext,
  makeFakeGetApiKey,
  FAKE_API_KEY,
  sseEvent,
} from './provider-test-helpers';

const BASE_URL = 'https://generativelanguage.googleapis.com/v1beta';

function makeConfig(overrides: Partial<ProviderConfig> = {}): ProviderConfig {
  return {
    id: 'gemini-pro',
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
    ...overrides,
  };
}

const server = setupServer();

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe('GeminiProvider', () => {
  it('satisfies LlmProvider interface with correct id, name, and capabilities', () => {
    const provider = new GeminiProvider(makeConfig(), makeFakeGetApiKey());
    expect(provider.id).toBe('gemini-pro');
    expect(provider.name).toBe('Gemini 1.5 Pro');
    expect(provider.capabilities.streaming).toBe(true);
    expect(provider.capabilities.functionCalling).toBe(true);
    expect(provider.capabilities.vision).toBe(true);
    expect(provider.capabilities.maxContextTokens).toBe(1000000);
    expect(typeof provider.generateStream).toBe('function');
    expect(typeof provider.generateDecisions).toBe('function');
  });

  it('capabilities do not include voice or realtime', () => {
    const provider = new GeminiProvider(makeConfig(), makeFakeGetApiKey());
    expect(provider.capabilities.voiceInput).toBeUndefined();
    expect(provider.capabilities.voiceOutput).toBeUndefined();
    expect(provider.capabilities.realtimeConversation).toBeUndefined();
  });

  it('generateStream yields LlmTextChunk objects from SSE response', async () => {
    server.use(
      http.post(`${BASE_URL}/models/gemini-1.5-pro:streamGenerateContent`, () => {
        const body =
          sseEvent(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Hello' }] } }] })) +
          sseEvent(JSON.stringify({ candidates: [{ content: { parts: [{ text: ' Gemini' }] }, finishReason: 'STOP' }] }));

        return new HttpResponse(body, {
          headers: { 'Content-Type': 'text/event-stream' },
        });
      }),
    );

    const provider = new GeminiProvider(makeConfig(), makeFakeGetApiKey());
    const chunks: Array<{ content: string; done: boolean }> = [];
    for await (const chunk of provider.generateStream(makePlannerContext())) {
      chunks.push(chunk);
    }

    expect(chunks.length).toBeGreaterThanOrEqual(1);
    expect(chunks.some((c) => c.content === 'Hello')).toBe(true);
    expect(chunks[chunks.length - 1].done).toBe(true);
  });

  it('generateDecisions returns AgentDecision array', async () => {
    const decisions = [{ type: 'respond', content: 'Gemini response.' }];
    server.use(
      http.post(`${BASE_URL}/models/gemini-1.5-pro:generateContent`, () => {
        return HttpResponse.json({
          candidates: [{ content: { parts: [{ text: JSON.stringify(decisions) }] } }],
        });
      }),
    );

    const provider = new GeminiProvider(makeConfig(), makeFakeGetApiKey());
    const result = await provider.generateDecisions(makePlannerContext());
    expect(result).toHaveLength(1);
    expect(result[0].type).toBe('respond');
  });

  it('sends API key as query parameter', async () => {
    let capturedUrl = '';
    server.use(
      http.post(`${BASE_URL}/models/gemini-1.5-pro:generateContent`, ({ request }) => {
        capturedUrl = request.url;
        return HttpResponse.json({
          candidates: [{ content: { parts: [{ text: '[]' }] } }],
        });
      }),
    );

    const provider = new GeminiProvider(makeConfig(), makeFakeGetApiKey());
    await provider.generateDecisions(makePlannerContext());
    expect(capturedUrl).toContain(`key=${FAKE_API_KEY}`);
  });

  it('throws ProviderError with auth code on 401', async () => {
    server.use(
      http.post(`${BASE_URL}/models/gemini-1.5-pro:generateContent`, () => {
        return HttpResponse.json(
          { error: { message: 'API key not valid', status: 'UNAUTHENTICATED' } },
          { status: 401 },
        );
      }),
    );

    const provider = new GeminiProvider(makeConfig(), makeFakeGetApiKey());
    try {
      await provider.generateDecisions(makePlannerContext());
      expect.fail('should have thrown');
    } catch (e) {
      expect(e).toBeInstanceOf(ProviderError);
      expect((e as ProviderError).code).toBe('auth');
    }
  });

  it('throws ProviderError with rate_limit code on 429', async () => {
    server.use(
      http.post(`${BASE_URL}/models/gemini-1.5-pro:generateContent`, () => {
        return HttpResponse.json(
          { error: { message: 'Quota exceeded', status: 'RESOURCE_EXHAUSTED' } },
          { status: 429 },
        );
      }),
    );

    const provider = new GeminiProvider(makeConfig(), makeFakeGetApiKey());
    try {
      await provider.generateDecisions(makePlannerContext());
      expect.fail('should have thrown');
    } catch (e) {
      expect(e).toBeInstanceOf(ProviderError);
      expect((e as ProviderError).code).toBe('rate_limit');
    }
  });

  it('uses systemInstruction for system content', async () => {
    let capturedBody: Record<string, unknown> = {};
    server.use(
      http.post(`${BASE_URL}/models/gemini-1.5-pro:generateContent`, async ({ request }) => {
        capturedBody = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json({
          candidates: [{ content: { parts: [{ text: '[]' }] } }],
        });
      }),
    );

    const provider = new GeminiProvider(makeConfig(), makeFakeGetApiKey());
    await provider.generateDecisions(makePlannerContext({ systemPreamble: 'System instructions here' }));
    expect(capturedBody.systemInstruction).toBeDefined();
  });
});
