import { describe, it, expect } from 'vitest';
import { ProviderError, classifyHttpError } from '@/lib/providers/provider-error';

describe('ProviderError', () => {
  it('sets all fields from constructor params', () => {
    const error = new ProviderError({
      code: 'auth',
      message: 'Invalid API key',
      providerId: 'openai-gpt4o',
      httpStatus: 401,
      vendor: 'openai',
    });

    expect(error).toBeInstanceOf(Error);
    expect(error).toBeInstanceOf(ProviderError);
    expect(error.code).toBe('auth');
    expect(error.message).toBe('Invalid API key');
    expect(error.providerId).toBe('openai-gpt4o');
    expect(error.httpStatus).toBe(401);
    expect(error.vendor).toBe('openai');
    expect(error.name).toBe('ProviderError');
  });

  it('is retryable for rate_limit', () => {
    const error = new ProviderError({
      code: 'rate_limit',
      message: 'Too many requests',
      providerId: 'openai-gpt4o',
      httpStatus: 429,
    });
    expect(error.retryable).toBe(true);
  });

  it('is retryable for network', () => {
    const error = new ProviderError({
      code: 'network',
      message: 'Connection failed',
      providerId: 'openai-gpt4o',
    });
    expect(error.retryable).toBe(true);
  });

  it('is not retryable for auth', () => {
    const error = new ProviderError({
      code: 'auth',
      message: 'Unauthorized',
      providerId: 'openai-gpt4o',
      httpStatus: 401,
    });
    expect(error.retryable).toBe(false);
  });

  it('is not retryable for unsupported_capability', () => {
    const error = new ProviderError({
      code: 'unsupported_capability',
      message: 'Voice not supported',
      providerId: 'claude-sonnet',
    });
    expect(error.retryable).toBe(false);
  });

  it('preserves the cause if provided', () => {
    const cause = new Error('original');
    const error = new ProviderError({
      code: 'network',
      message: 'Wrapped',
      providerId: 'test',
      cause,
    });
    expect(error.cause).toBe(cause);
  });
});

describe('classifyHttpError', () => {
  it('maps 401 to auth', () => {
    expect(classifyHttpError(401, '{"error":{"message":"Invalid key"}}', 'openai')).toBe('auth');
  });

  it('maps 403 to auth', () => {
    expect(classifyHttpError(403, '{}', 'gemini')).toBe('auth');
  });

  it('maps 429 to rate_limit', () => {
    expect(classifyHttpError(429, '{"error":{"message":"Rate limit"}}', 'openai')).toBe('rate_limit');
  });

  it('detects context_length from OpenAI error body', () => {
    const body = JSON.stringify({
      error: { message: "This model's maximum context length is 128000 tokens", type: 'invalid_request_error' },
    });
    expect(classifyHttpError(400, body, 'openai')).toBe('context_length');
  });

  it('detects context_length from Claude error body', () => {
    const body = JSON.stringify({
      error: { message: 'prompt is too long: 200000 tokens > 200000 maximum', type: 'invalid_request_error' },
    });
    expect(classifyHttpError(400, body, 'claude')).toBe('context_length');
  });

  it('detects rate_limit from Gemini RESOURCE_EXHAUSTED', () => {
    const body = JSON.stringify({
      error: { status: 'RESOURCE_EXHAUSTED', message: 'Quota exceeded' },
    });
    expect(classifyHttpError(429, body, 'gemini')).toBe('rate_limit');
  });

  it('returns unknown for unrecognized status', () => {
    expect(classifyHttpError(500, '{"error":{}}', 'openai')).toBe('unknown');
  });
});
