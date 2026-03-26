import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { ClaudeProvider } from '@/lib/providers/claude/claude-provider';
import { ProviderError } from '@/lib/providers/provider-error';
import type { ProviderConfig } from '@/lib/providers/provider-config';
import {
  makeFakeGetApiKey,
  FAKE_API_KEY,
  sseEvent,
} from './provider-test-helpers';

const BASE_URL = 'https://api.anthropic.com/v1';

function makeConfig(overrides: Partial<ProviderConfig> = {}): ProviderConfig {
  return {
    id: 'claude-sonnet',
    vendor: 'claude',
    model: {
      modelId: 'claude-sonnet-4-20250514',
      displayName: 'Claude Sonnet',
      maxContextTokens: 200000,
      supportsVision: true,
      supportsFunctionCalling: true,
      supportsStructuredOutput: true,
      supportsStreaming: true,
    },
    apiKeySecretName: 'claude-key',
    ...overrides,
  };
}

const server = setupServer();

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe('ClaudeProvider', () => {
  it('satisfies LlmProvider interface with correct id, name, and capabilities', () => {
    const provider = new ClaudeProvider(makeConfig(), makeFakeGetApiKey());
    expect(provider.id).toBe('claude-sonnet');
    expect(provider.name).toBe('Claude Sonnet');
    expect(provider.capabilities.streaming).toBe(true);
    expect(provider.capabilities.functionCalling).toBe(true);
    expect(provider.capabilities.vision).toBe(true);
    expect(provider.capabilities.maxContextTokens).toBe(200000);
    expect(typeof provider.generateResponse).toBe('function');
    expect(typeof provider.generateResponseStream).toBe('function');
  });

  it('capabilities do not include voice or realtime', () => {
    const provider = new ClaudeProvider(makeConfig(), makeFakeGetApiKey());
    expect(provider.capabilities.voiceInput).toBeUndefined();
    expect(provider.capabilities.voiceOutput).toBeUndefined();
    expect(provider.capabilities.realtimeConversation).toBeUndefined();
  });

  it('generateResponseStream yields LlmResponseChunk from SSE response', async () => {
    server.use(
      http.post(`${BASE_URL}/messages`, () => {
        const body =
          sseEvent(JSON.stringify({ type: 'message_start', message: { id: 'msg-1' } }), 'message_start') +
          sseEvent(JSON.stringify({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }), 'content_block_start') +
          sseEvent(JSON.stringify({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Hello' } }), 'content_block_delta') +
          sseEvent(JSON.stringify({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: ' Claude' } }), 'content_block_delta') +
          sseEvent(JSON.stringify({ type: 'content_block_stop', index: 0 }), 'content_block_stop') +
          sseEvent(JSON.stringify({ type: 'message_stop' }), 'message_stop');

        return new HttpResponse(body, {
          headers: { 'Content-Type': 'text/event-stream' },
        });
      }),
    );

    const provider = new ClaudeProvider(makeConfig(), makeFakeGetApiKey());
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

  it('generateResponse returns LlmResponse with tool calls', async () => {
    server.use(
      http.post(`${BASE_URL}/messages`, () => {
        return HttpResponse.json({
          id: 'msg-1',
          type: 'message',
          role: 'assistant',
          content: [
            {
              type: 'tool_use',
              id: 'tu-1',
              name: 'web_search',
              input: { query: 'test' },
            },
          ],
          stop_reason: 'tool_use',
        });
      }),
    );

    const provider = new ClaudeProvider(makeConfig(), makeFakeGetApiKey());
    const result = await provider.generateResponse('system', [{ role: 'user', content: 'search' }], [
      { name: 'web_search', description: 'Search', inputSchema: { type: 'object' } },
    ]);
    expect(result.toolCalls).toHaveLength(1);
    expect(result.toolCalls[0].name).toBe('web_search');
    expect(result.stopReason).toBe('tool_use');
  });

  it('sends x-api-key header (not Authorization)', async () => {
    let capturedHeaders: Record<string, string> = {};
    server.use(
      http.post(`${BASE_URL}/messages`, ({ request }) => {
        capturedHeaders = {
          'x-api-key': request.headers.get('x-api-key') ?? '',
          authorization: request.headers.get('authorization') ?? '',
        };
        return HttpResponse.json({
          id: 'msg-1',
          type: 'message',
          role: 'assistant',
          content: [{ type: 'text', text: 'hello' }],
          stop_reason: 'end_turn',
        });
      }),
    );

    const provider = new ClaudeProvider(makeConfig(), makeFakeGetApiKey());
    await provider.generateResponse('system', [], []);
    expect(capturedHeaders['x-api-key']).toBe(FAKE_API_KEY);
    expect(capturedHeaders.authorization).toBe('');
  });

  it('sends anthropic-version and anthropic-dangerous-direct-browser-access headers', async () => {
    let capturedHeaders: Record<string, string> = {};
    server.use(
      http.post(`${BASE_URL}/messages`, ({ request }) => {
        capturedHeaders = {
          'anthropic-version': request.headers.get('anthropic-version') ?? '',
          'anthropic-dangerous-direct-browser-access':
            request.headers.get('anthropic-dangerous-direct-browser-access') ?? '',
        };
        return HttpResponse.json({
          id: 'msg-1',
          type: 'message',
          role: 'assistant',
          content: [{ type: 'text', text: '' }],
          stop_reason: 'end_turn',
        });
      }),
    );

    const provider = new ClaudeProvider(makeConfig(), makeFakeGetApiKey());
    await provider.generateResponse('system', [], []);
    expect(capturedHeaders['anthropic-version']).toBe('2023-06-01');
    expect(capturedHeaders['anthropic-dangerous-direct-browser-access']).toBe('true');
  });

  it('throws ProviderError with auth code on 401', async () => {
    server.use(
      http.post(`${BASE_URL}/messages`, () => {
        return HttpResponse.json(
          { error: { message: 'Invalid API key', type: 'authentication_error' } },
          { status: 401 },
        );
      }),
    );

    const provider = new ClaudeProvider(makeConfig(), makeFakeGetApiKey());
    try {
      await provider.generateResponse('system', [], []);
      expect.fail('should have thrown');
    } catch (e) {
      expect(e).toBeInstanceOf(ProviderError);
      expect((e as ProviderError).code).toBe('auth');
    }
  });

  it('sends system content as top-level system field', async () => {
    let capturedBody: Record<string, unknown> = {};
    server.use(
      http.post(`${BASE_URL}/messages`, async ({ request }) => {
        capturedBody = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json({
          id: 'msg-1',
          type: 'message',
          role: 'assistant',
          content: [{ type: 'text', text: '' }],
          stop_reason: 'end_turn',
        });
      }),
    );

    const provider = new ClaudeProvider(makeConfig(), makeFakeGetApiKey());
    await provider.generateResponse('Be helpful.', [{ role: 'user', content: 'hi' }], []);
    expect(typeof capturedBody.system).toBe('string');
    expect(capturedBody.system).toContain('Be helpful.');
  });

  it('sends max_tokens in request body', async () => {
    let capturedBody: Record<string, unknown> = {};
    server.use(
      http.post(`${BASE_URL}/messages`, async ({ request }) => {
        capturedBody = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json({
          id: 'msg-1',
          type: 'message',
          role: 'assistant',
          content: [{ type: 'text', text: '' }],
          stop_reason: 'end_turn',
        });
      }),
    );

    const provider = new ClaudeProvider(makeConfig(), makeFakeGetApiKey());
    await provider.generateResponse('system', [], []);
    expect(capturedBody.max_tokens).toBeDefined();
    expect(typeof capturedBody.max_tokens).toBe('number');
  });

  it('generateStructuredResponse sends output_config and returns parsed JSON', async () => {
    let capturedBody: Record<string, unknown> = {};
    server.use(
      http.post(`${BASE_URL}/messages`, async ({ request }) => {
        capturedBody = await request.json() as Record<string, unknown>;
        return HttpResponse.json({
          content: [{ type: 'text', text: '{"name":"test-skill","value":42}' }],
          stop_reason: 'end_turn',
        });
      }),
    );

    const provider = new ClaudeProvider(makeConfig(), makeFakeGetApiKey());
    const result = await provider.generateStructuredResponse(
      'system prompt',
      [{ role: 'user', content: 'generate' }],
      { name: 'test_schema', schema: { type: 'object', properties: { name: { type: 'string' }, value: { type: 'number' } }, required: ['name', 'value'] } },
    );

    expect(result).toEqual({ name: 'test-skill', value: 42 });
    expect(capturedBody.output_config).toEqual({
      format: {
        type: 'json_schema',
        schema: { type: 'object', properties: { name: { type: 'string' }, value: { type: 'number' } }, required: ['name', 'value'] },
      },
    });
    // Should NOT have tools
    expect(capturedBody.tools).toBeUndefined();
  });

  it('declares structuredOutput capability', () => {
    const provider = new ClaudeProvider(makeConfig(), makeFakeGetApiKey());
    expect(provider.capabilities.structuredOutput).toBe(true);
  });
});
