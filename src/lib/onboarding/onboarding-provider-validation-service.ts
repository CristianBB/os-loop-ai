import type { ProviderVendor } from '@/lib/providers/provider-config';
import { DEFAULT_BASE_URLS } from '@/lib/providers/provider-config';

export interface ApiKeyValidationResult {
  valid: boolean;
  error: string | null;
}

const VALIDATION_TIMEOUT_MS = 10_000;

export async function validateApiKey(
  vendor: ProviderVendor,
  apiKey: string,
): Promise<ApiKeyValidationResult> {
  try {
    switch (vendor) {
      case 'openai':
        return await validateOpenAi(apiKey);
      case 'gemini':
        return await validateGemini(apiKey);
      case 'claude':
        return await validateClaude(apiKey);
      default:
        return { valid: false, error: `Unknown provider: ${vendor}` };
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { valid: false, error: 'Request timed out. Check your connection.' };
    }
    return { valid: false, error: 'Could not reach provider. Check your connection.' };
  }
}

async function validateOpenAi(apiKey: string): Promise<ApiKeyValidationResult> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), VALIDATION_TIMEOUT_MS);

  try {
    const res = await fetch(`${DEFAULT_BASE_URLS.openai}/models`, {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: controller.signal,
    });

    if (res.ok) {
      return { valid: true, error: null };
    }

    if (res.status === 401) {
      return { valid: false, error: 'Invalid OpenAI API key.' };
    }

    return { valid: false, error: `OpenAI returned status ${res.status}.` };
  } finally {
    clearTimeout(timeout);
  }
}

async function validateGemini(apiKey: string): Promise<ApiKeyValidationResult> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), VALIDATION_TIMEOUT_MS);

  try {
    const res = await fetch(`${DEFAULT_BASE_URLS.gemini}/models?key=${apiKey}`, {
      signal: controller.signal,
    });

    if (res.ok) {
      return { valid: true, error: null };
    }

    if (res.status === 400 || res.status === 403) {
      return { valid: false, error: 'Invalid Gemini API key.' };
    }

    return { valid: false, error: `Gemini returned status ${res.status}.` };
  } finally {
    clearTimeout(timeout);
  }
}

async function validateClaude(apiKey: string): Promise<ApiKeyValidationResult> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), VALIDATION_TIMEOUT_MS);

  try {
    const res = await fetch(`${DEFAULT_BASE_URLS.claude}/messages`, {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
        'content-type': 'application/json',
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({}),
      signal: controller.signal,
    });

    // 400 with an invalid_request_error means auth passed but body is bad — key is valid
    if (res.status === 400) {
      return { valid: true, error: null };
    }

    if (res.ok) {
      return { valid: true, error: null };
    }

    if (res.status === 401) {
      return { valid: false, error: 'Invalid Anthropic API key.' };
    }

    return { valid: false, error: `Anthropic returned status ${res.status}.` };
  } finally {
    clearTimeout(timeout);
  }
}
