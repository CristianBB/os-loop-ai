import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { z } from 'zod';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { GeminiProvider } from '@/lib/providers/gemini/gemini-provider';
import { ProviderError } from '@/lib/providers/provider-error';
import type { ProviderConfig } from '@/lib/providers/provider-config';
import {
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
      modelId: 'gemini-2.5-pro',
      displayName: 'Gemini 2.5 Pro',
      maxContextTokens: 1000000,
      supportsVision: true,
      supportsFunctionCalling: true,
      supportsStructuredOutput: true,
      supportsStreaming: true,
    },
    apiKeySecretName: 'gemini-key',
    ...overrides,
  };
}

const TestSchema = z.object({
  name: z.string(),
  value: z.number(),
});

const server = setupServer();

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe('GeminiProvider', () => {
  it('satisfies LlmProvider interface with correct id, name, and capabilities', () => {
    const provider = new GeminiProvider(makeConfig(), makeFakeGetApiKey());
    expect(provider.id).toBe('gemini-pro');
    expect(provider.name).toBe('Gemini 2.5 Pro');
    expect(provider.capabilities.streaming).toBe(true);
    expect(provider.capabilities.functionCalling).toBe(true);
    expect(provider.capabilities.vision).toBe(true);
    expect(provider.capabilities.maxContextTokens).toBe(1000000);
    expect(typeof provider.generateResponse).toBe('function');
    expect(typeof provider.generateResponseStream).toBe('function');
  });

  it('capabilities do not include voice or realtime', () => {
    const provider = new GeminiProvider(makeConfig(), makeFakeGetApiKey());
    expect(provider.capabilities.voiceInput).toBeUndefined();
    expect(provider.capabilities.voiceOutput).toBeUndefined();
    expect(provider.capabilities.realtimeConversation).toBeUndefined();
  });

  it('generateResponseStream yields LlmResponseChunk from SSE response', async () => {
    server.use(
      http.post(`${BASE_URL}/models/gemini-2.5-pro:streamGenerateContent`, () => {
        const body =
          sseEvent(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Hello' }] } }] })) +
          sseEvent(JSON.stringify({ candidates: [{ content: { parts: [{ text: ' Gemini' }] }, finishReason: 'STOP' }] }));

        return new HttpResponse(body, {
          headers: { 'Content-Type': 'text/event-stream' },
        });
      }),
    );

    const provider = new GeminiProvider(makeConfig(), makeFakeGetApiKey());
    const chunks: Array<{ type: string }> = [];
    for await (const chunk of provider.generateResponseStream('system prompt', [{ role: 'user', content: 'hi' }], [])) {
      chunks.push(chunk);
    }

    expect(chunks.length).toBeGreaterThanOrEqual(1);
    const textChunks = chunks.filter((c) => c.type === 'text_delta');
    expect(textChunks.length).toBeGreaterThanOrEqual(1);
    const doneChunks = chunks.filter((c) => c.type === 'done');
    expect(doneChunks).toHaveLength(1);
  });

  it('generateResponse returns LlmResponse with text', async () => {
    server.use(
      http.post(`${BASE_URL}/models/gemini-2.5-pro:generateContent`, () => {
        return HttpResponse.json({
          candidates: [{ content: { parts: [{ text: 'Gemini response.' }] }, finishReason: 'STOP' }],
        });
      }),
    );

    const provider = new GeminiProvider(makeConfig(), makeFakeGetApiKey());
    const result = await provider.generateResponse('system', [{ role: 'user', content: 'hi' }], []);
    expect(result.textContent).toBe('Gemini response.');
    expect(result.toolCalls).toEqual([]);
    expect(result.stopReason).toBe('end_turn');
  });

  it('sends API key as x-goog-api-key header', async () => {
    let capturedApiKey = '';
    server.use(
      http.post(`${BASE_URL}/models/gemini-2.5-pro:generateContent`, ({ request }) => {
        capturedApiKey = request.headers.get('x-goog-api-key') ?? '';
        return HttpResponse.json({
          candidates: [{ content: { parts: [{ text: '' }] } }],
        });
      }),
    );

    const provider = new GeminiProvider(makeConfig(), makeFakeGetApiKey());
    await provider.generateResponse('system', [{ role: 'user', content: 'hi' }], []);
    expect(capturedApiKey).toBe(FAKE_API_KEY);
  });

  it('throws ProviderError with auth code on UNAUTHENTICATED error', async () => {
    server.use(
      http.post(`${BASE_URL}/models/gemini-2.5-pro:generateContent`, () => {
        return HttpResponse.json(
          { error: { message: 'API key not valid. UNAUTHENTICATED', status: 'UNAUTHENTICATED' } },
          { status: 401 },
        );
      }),
    );

    const provider = new GeminiProvider(makeConfig(), makeFakeGetApiKey());
    try {
      await provider.generateResponse('system', [{ role: 'user', content: 'hi' }], []);
      expect.fail('should have thrown');
    } catch (e) {
      expect(e).toBeInstanceOf(ProviderError);
      expect((e as ProviderError).code).toBe('auth');
    }
  });

  it('throws ProviderError with rate_limit code on RESOURCE_EXHAUSTED error', async () => {
    server.use(
      http.post(`${BASE_URL}/models/gemini-2.5-pro:generateContent`, () => {
        return HttpResponse.json(
          { error: { message: 'Quota exceeded. RESOURCE_EXHAUSTED', status: 'RESOURCE_EXHAUSTED' } },
          { status: 429 },
        );
      }),
    );

    const provider = new GeminiProvider(makeConfig(), makeFakeGetApiKey());
    try {
      await provider.generateResponse('system', [{ role: 'user', content: 'hi' }], []);
      expect.fail('should have thrown');
    } catch (e) {
      expect(e).toBeInstanceOf(ProviderError);
      expect((e as ProviderError).code).toBe('rate_limit');
    }
  });

  it('uses systemInstruction for system content', async () => {
    let capturedBody: Record<string, unknown> = {};
    server.use(
      http.post(`${BASE_URL}/models/gemini-2.5-pro:generateContent`, async ({ request }) => {
        capturedBody = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json({
          candidates: [{ content: { parts: [{ text: '' }] } }],
        });
      }),
    );

    const provider = new GeminiProvider(makeConfig(), makeFakeGetApiKey());
    await provider.generateResponse('System instructions here', [{ role: 'user', content: 'hi' }], []);
    // SDK wraps systemInstruction in config
    expect(capturedBody.systemInstruction || (capturedBody.config as Record<string, unknown>)?.systemInstruction).toBeDefined();
  });

  it('generateStructuredResponse uses responseJsonSchema via SDK and returns validated output', async () => {
    server.use(
      http.post(`${BASE_URL}/models/gemini-2.5-pro:generateContent`, async ({ request }) => {
        const body = await request.json() as Record<string, unknown>;
        // SDK sends generationConfig or config with responseMimeType
        const config = body.config as Record<string, unknown> | undefined;
        const genConfig = body.generationConfig as Record<string, unknown> | undefined;
        const relevantConfig = config || genConfig;
        expect(relevantConfig).toBeDefined();
        return HttpResponse.json({
          candidates: [{ content: { parts: [{ text: '{"name":"test-skill","value":42}' }] } }],
        });
      }),
    );

    const provider = new GeminiProvider(makeConfig(), makeFakeGetApiKey());
    const result = await provider.generateStructuredResponse(
      'system prompt',
      [{ role: 'user', content: 'generate' }],
      { name: 'test_schema', zodSchema: TestSchema },
    );

    expect(result).toEqual({ name: 'test-skill', value: 42 });
  });

  it('declares structuredOutput capability', () => {
    const provider = new GeminiProvider(makeConfig(), makeFakeGetApiKey());
    expect(provider.capabilities.structuredOutput).toBe(true);
  });
});
