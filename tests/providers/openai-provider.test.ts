import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { OpenAiProvider } from '@/lib/providers/openai/openai-provider';
import { ProviderError } from '@/lib/providers/provider-error';
import type { ProviderConfig } from '@/lib/providers/provider-config';
import {
  makeFakeGetApiKey,
  FAKE_API_KEY,
  sseEvent,
} from './provider-test-helpers';

const BASE_URL = 'https://api.openai.com/v1';

function makeConfig(overrides: Partial<ProviderConfig> = {}): ProviderConfig {
  return {
    id: 'openai-gpt4o',
    vendor: 'openai',
    model: {
      modelId: 'gpt-4o',
      displayName: 'GPT-4o',
      maxContextTokens: 128000,
      supportsVision: true,
      supportsFunctionCalling: true,
      supportsStructuredOutput: true,
      supportsStreaming: true,
    },
    apiKeySecretName: 'openai-key',
    ...overrides,
  };
}

const server = setupServer();

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe('OpenAiProvider', () => {
  it('satisfies LlmProvider interface with correct id, name, and capabilities', () => {
    const provider = new OpenAiProvider(makeConfig(), makeFakeGetApiKey());
    expect(provider.id).toBe('openai-gpt4o');
    expect(provider.name).toBe('GPT-4o');
    expect(provider.capabilities.streaming).toBe(true);
    expect(provider.capabilities.functionCalling).toBe(true);
    expect(provider.capabilities.vision).toBe(true);
    expect(provider.capabilities.maxContextTokens).toBe(128000);
    expect(typeof provider.generateResponse).toBe('function');
    expect(typeof provider.generateResponseStream).toBe('function');
  });

  it('capabilities include voiceInput, voiceOutput, and realtimeConversation', () => {
    const provider = new OpenAiProvider(makeConfig(), makeFakeGetApiKey());
    expect(provider.capabilities.voiceInput).toBeDefined();
    expect(provider.capabilities.voiceInput!.supportedFormats).toContain('audio/webm');
    expect(provider.capabilities.voiceOutput).toBeDefined();
    expect(provider.capabilities.voiceOutput!.supportedVoices).toContain('alloy');
    expect(provider.capabilities.realtimeConversation).toBeDefined();
  });

  it('generateResponseStream yields LlmResponseChunk from SSE response', async () => {
    server.use(
      http.post(`${BASE_URL}/chat/completions`, () => {
        const body =
          sseEvent(JSON.stringify({ choices: [{ delta: { content: 'Hello' }, finish_reason: null }] })) +
          sseEvent(JSON.stringify({ choices: [{ delta: { content: ' world' }, finish_reason: null }] })) +
          sseEvent(JSON.stringify({ choices: [{ delta: {}, finish_reason: 'stop' }] })) +
          'data: [DONE]\n\n';

        return new HttpResponse(body, {
          headers: { 'Content-Type': 'text/event-stream' },
        });
      }),
    );

    const provider = new OpenAiProvider(makeConfig(), makeFakeGetApiKey());
    const chunks: Array<{ type: string }> = [];
    for await (const chunk of provider.generateResponseStream('system prompt', [{ role: 'user', content: 'hi' }], [])) {
      chunks.push(chunk);
    }

    expect(chunks.length).toBeGreaterThanOrEqual(2);
    const textChunks = chunks.filter((c) => c.type === 'text_delta');
    expect(textChunks.length).toBeGreaterThanOrEqual(1);
    const doneChunks = chunks.filter((c) => c.type === 'done');
    expect(doneChunks).toHaveLength(1);
  });

  it('generateResponse returns LlmResponse with text', async () => {
    server.use(
      http.post(`${BASE_URL}/chat/completions`, () => {
        return HttpResponse.json({
          choices: [{ message: { content: 'Hello from GPT!', tool_calls: undefined }, finish_reason: 'stop' }],
        });
      }),
    );

    const provider = new OpenAiProvider(makeConfig(), makeFakeGetApiKey());
    const result = await provider.generateResponse('system prompt', [{ role: 'user', content: 'hi' }], []);
    expect(result.textContent).toBe('Hello from GPT!');
    expect(result.toolCalls).toEqual([]);
    expect(result.stopReason).toBe('end_turn');
  });

  it('sends Authorization Bearer header', async () => {
    let capturedAuth = '';
    server.use(
      http.post(`${BASE_URL}/chat/completions`, ({ request }) => {
        capturedAuth = request.headers.get('authorization') ?? '';
        return HttpResponse.json({
          choices: [{ message: { content: '' }, finish_reason: 'stop' }],
        });
      }),
    );

    const provider = new OpenAiProvider(makeConfig(), makeFakeGetApiKey());
    await provider.generateResponse('system', [], []);
    expect(capturedAuth).toBe(`Bearer ${FAKE_API_KEY}`);
  });

  it('throws ProviderError with auth code on 401', async () => {
    server.use(
      http.post(`${BASE_URL}/chat/completions`, () => {
        return HttpResponse.json(
          { error: { message: 'Invalid API key', type: 'invalid_api_key' } },
          { status: 401 },
        );
      }),
    );

    const provider = new OpenAiProvider(makeConfig(), makeFakeGetApiKey());
    try {
      await provider.generateResponse('system', [], []);
      expect.fail('should have thrown');
    } catch (e) {
      expect(e).toBeInstanceOf(ProviderError);
      expect((e as ProviderError).code).toBe('auth');
      expect((e as ProviderError).httpStatus).toBe(401);
    }
  });

  it('throws ProviderError with rate_limit code on 429', async () => {
    server.use(
      http.post(`${BASE_URL}/chat/completions`, () => {
        return HttpResponse.json(
          { error: { message: 'Rate limit exceeded' } },
          { status: 429 },
        );
      }),
    );

    const provider = new OpenAiProvider(makeConfig(), makeFakeGetApiKey());
    try {
      await provider.generateResponse('system', [], []);
      expect.fail('should have thrown');
    } catch (e) {
      expect(e).toBeInstanceOf(ProviderError);
      expect((e as ProviderError).code).toBe('rate_limit');
      expect((e as ProviderError).retryable).toBe(true);
    }
  });

  it('voice transcribe sends multipart form data and returns text', async () => {
    server.use(
      http.post(`${BASE_URL}/audio/transcriptions`, () => {
        return HttpResponse.json({ text: 'Hello world transcription' });
      }),
    );

    const provider = new OpenAiProvider(makeConfig(), makeFakeGetApiKey());
    const audio = new Blob(['fake-audio'], { type: 'audio/webm' });
    const text = await provider.capabilities.voiceInput!.transcribe(audio);
    expect(text).toBe('Hello world transcription');
  });

  it('voice synthesize returns audio Blob', async () => {
    server.use(
      http.post(`${BASE_URL}/audio/speech`, () => {
        return new HttpResponse(new Uint8Array([0, 1, 2, 3]), {
          headers: { 'Content-Type': 'audio/mpeg' },
        });
      }),
    );

    const provider = new OpenAiProvider(makeConfig(), makeFakeGetApiKey());
    const blob = await provider.capabilities.voiceOutput!.synthesize('Hello', 'alloy');
    expect(blob.constructor.name).toBe('Blob');
    expect(blob.size).toBeGreaterThan(0);
  });

  it('generateStructuredResponse sends response_format and returns parsed JSON', async () => {
    let capturedBody: Record<string, unknown> = {};
    server.use(
      http.post(`${BASE_URL}/chat/completions`, async ({ request }) => {
        capturedBody = await request.json() as Record<string, unknown>;
        return HttpResponse.json({
          choices: [{ message: { content: '{"name":"test-skill","value":42}' }, finish_reason: 'stop' }],
        });
      }),
    );

    const provider = new OpenAiProvider(makeConfig(), makeFakeGetApiKey());
    const result = await provider.generateStructuredResponse(
      'system prompt',
      [{ role: 'user', content: 'generate' }],
      { name: 'test_schema', schema: { type: 'object', properties: { name: { type: 'string' }, value: { type: 'number' } }, required: ['name', 'value'] } },
    );

    expect(result).toEqual({ name: 'test-skill', value: 42 });
    expect(capturedBody.response_format).toEqual({
      type: 'json_schema',
      json_schema: {
        name: 'test_schema',
        schema: { type: 'object', properties: { name: { type: 'string' }, value: { type: 'number' } }, required: ['name', 'value'] },
        strict: true,
      },
    });
    // Should NOT have tools
    expect(capturedBody.tools).toBeUndefined();
  });

  it('declares structuredOutput capability', () => {
    const provider = new OpenAiProvider(makeConfig(), makeFakeGetApiKey());
    expect(provider.capabilities.structuredOutput).toBe(true);
  });
});
