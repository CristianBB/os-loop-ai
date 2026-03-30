import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { validateApiKey } from '@/lib/onboarding/onboarding-provider-validation-service';

const server = setupServer();

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe('validateApiKey', () => {
  describe('openai', () => {
    it('returns valid when API responds with 200', async () => {
      server.use(
        http.get('https://api.openai.com/v1/models', () =>
          HttpResponse.json({ data: [{ id: 'gpt-5.4' }] }),
        ),
      );

      const result = await validateApiKey('openai', 'sk-valid-key');
      expect(result.valid).toBe(true);
      expect(result.error).toBeNull();
    });

    it('returns invalid when API responds with 401', async () => {
      server.use(
        http.get('https://api.openai.com/v1/models', () =>
          HttpResponse.json(
            { error: { message: 'Invalid API key' } },
            { status: 401 },
          ),
        ),
      );

      const result = await validateApiKey('openai', 'sk-bad-key');
      expect(result.valid).toBe(false);
      expect(result.error).toBeTruthy();
    });
  });

  describe('gemini', () => {
    it('returns valid when API responds with 200', async () => {
      server.use(
        http.get('https://generativelanguage.googleapis.com/v1beta/models', () =>
          HttpResponse.json({ models: [{ name: 'gemini-2.5-pro' }] }),
        ),
      );

      const result = await validateApiKey('gemini', 'valid-gemini-key');
      expect(result.valid).toBe(true);
      expect(result.error).toBeNull();
    });

    it('returns invalid when API responds with 403', async () => {
      server.use(
        http.get('https://generativelanguage.googleapis.com/v1beta/models', () =>
          HttpResponse.json(
            { error: { message: 'API key not valid' } },
            { status: 403 },
          ),
        ),
      );

      const result = await validateApiKey('gemini', 'bad-gemini-key');
      expect(result.valid).toBe(false);
      expect(result.error).toBeTruthy();
    });
  });

  describe('claude', () => {
    it('returns valid when API responds with 400 (auth passed, bad request body)', async () => {
      server.use(
        http.post('https://api.anthropic.com/v1/messages', () =>
          HttpResponse.json(
            { type: 'error', error: { type: 'invalid_request_error', message: 'messages: is required' } },
            { status: 400 },
          ),
        ),
      );

      const result = await validateApiKey('claude', 'valid-claude-key');
      expect(result.valid).toBe(true);
      expect(result.error).toBeNull();
    });

    it('returns invalid when API responds with 401', async () => {
      server.use(
        http.post('https://api.anthropic.com/v1/messages', () =>
          HttpResponse.json(
            { type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } },
            { status: 401 },
          ),
        ),
      );

      const result = await validateApiKey('claude', 'bad-claude-key');
      expect(result.valid).toBe(false);
      expect(result.error).toBeTruthy();
    });

    it('sends anthropic-dangerous-direct-browser-access header for CORS', async () => {
      let capturedHeaders: Headers | undefined;
      server.use(
        http.post('https://api.anthropic.com/v1/messages', ({ request }) => {
          capturedHeaders = request.headers;
          return HttpResponse.json(
            { type: 'error', error: { type: 'invalid_request_error', message: 'messages: is required' } },
            { status: 400 },
          );
        }),
      );

      await validateApiKey('claude', 'valid-claude-key');
      expect(capturedHeaders?.get('anthropic-dangerous-direct-browser-access')).toBe('true');
    });
  });

  describe('network error', () => {
    it('returns a network error message when fetch fails', async () => {
      server.use(
        http.get('https://api.openai.com/v1/models', () =>
          HttpResponse.error(),
        ),
      );

      const result = await validateApiKey('openai', 'sk-some-key');
      expect(result.valid).toBe(false);
      expect(result.error).toContain('Could not reach provider');
    });
  });
});
