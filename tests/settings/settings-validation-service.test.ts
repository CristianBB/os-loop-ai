import { describe, it, expect } from 'vitest';
import {
  validateProviderSelection,
  validateModelForProvider,
  validateCompactionThresholds,
  validateMemoryRetrievalLimits,
  validateBaseUrl,
  validateSettings,
} from '@/lib/settings/settings-validation-service';

describe('validateProviderSelection', () => {
  it('accepts openai', () => {
    const result = validateProviderSelection('openai');
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it('accepts gemini', () => {
    const result = validateProviderSelection('gemini');
    expect(result.valid).toBe(true);
  });

  it('accepts claude', () => {
    const result = validateProviderSelection('claude');
    expect(result.valid).toBe(true);
  });

  it('rejects unknown provider', () => {
    const result = validateProviderSelection('unknown-vendor');
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
  });

  it('rejects empty string', () => {
    const result = validateProviderSelection('');
    expect(result.valid).toBe(false);
  });
});

describe('validateModelForProvider', () => {
  it('accepts gpt-5.4 for openai', () => {
    const result = validateModelForProvider('openai', 'gpt-5.4');
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it('accepts gemini-2.5-pro for gemini', () => {
    const result = validateModelForProvider('gemini', 'gemini-2.5-pro');
    expect(result.valid).toBe(true);
  });

  it('rejects gemini model for openai provider', () => {
    const result = validateModelForProvider('openai', 'gemini-2.5-pro');
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
  });

  it('rejects unknown model', () => {
    const result = validateModelForProvider('openai', 'nonexistent-model');
    expect(result.valid).toBe(false);
  });

  it('rejects unknown provider', () => {
    const result = validateModelForProvider('bad-vendor', 'gpt-5.4');
    expect(result.valid).toBe(false);
  });
});

describe('validateCompactionThresholds', () => {
  it('accepts valid thresholds', () => {
    const result = validateCompactionThresholds({
      maxTurns: 50,
      maxTokenBudget: 8000,
      preserveRecentTurns: 10,
    });
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it('rejects negative maxTurns', () => {
    const result = validateCompactionThresholds({
      maxTurns: -1,
      maxTokenBudget: 8000,
      preserveRecentTurns: 10,
    });
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
  });

  it('rejects zero maxTokenBudget', () => {
    const result = validateCompactionThresholds({
      maxTurns: 50,
      maxTokenBudget: 0,
      preserveRecentTurns: 10,
    });
    expect(result.valid).toBe(false);
  });

  it('rejects preserveRecentTurns greater than maxTurns', () => {
    const result = validateCompactionThresholds({
      maxTurns: 10,
      maxTokenBudget: 8000,
      preserveRecentTurns: 20,
    });
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('preserveRecentTurns must not exceed maxTurns');
  });

  it('rejects negative preserveRecentTurns', () => {
    const result = validateCompactionThresholds({
      maxTurns: 50,
      maxTokenBudget: 8000,
      preserveRecentTurns: -5,
    });
    expect(result.valid).toBe(false);
  });
});

describe('validateMemoryRetrievalLimits', () => {
  it('accepts valid limits', () => {
    const result = validateMemoryRetrievalLimits({
      maxResults: 10,
      minRelevanceScore: 0.5,
    });
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it('rejects maxResults of zero', () => {
    const result = validateMemoryRetrievalLimits({
      maxResults: 0,
      minRelevanceScore: 0.5,
    });
    expect(result.valid).toBe(false);
  });

  it('rejects negative maxResults', () => {
    const result = validateMemoryRetrievalLimits({
      maxResults: -3,
      minRelevanceScore: 0.5,
    });
    expect(result.valid).toBe(false);
  });

  it('rejects minRelevanceScore greater than 1', () => {
    const result = validateMemoryRetrievalLimits({
      maxResults: 10,
      minRelevanceScore: 1.5,
    });
    expect(result.valid).toBe(false);
  });

  it('rejects negative minRelevanceScore', () => {
    const result = validateMemoryRetrievalLimits({
      maxResults: 10,
      minRelevanceScore: -0.1,
    });
    expect(result.valid).toBe(false);
  });

  it('accepts boundary values 0 and 1 for minRelevanceScore', () => {
    expect(validateMemoryRetrievalLimits({ maxResults: 5, minRelevanceScore: 0 }).valid).toBe(true);
    expect(validateMemoryRetrievalLimits({ maxResults: 5, minRelevanceScore: 1 }).valid).toBe(true);
  });
});

describe('validateBaseUrl', () => {
  it('accepts valid https URL', () => {
    const result = validateBaseUrl('https://api.openai.com/v1');
    expect(result.valid).toBe(true);
  });

  it('accepts valid http URL', () => {
    const result = validateBaseUrl('http://localhost:8080');
    expect(result.valid).toBe(true);
  });

  it('rejects invalid URL', () => {
    const result = validateBaseUrl('not a url');
    expect(result.valid).toBe(false);
  });

  it('rejects empty string', () => {
    const result = validateBaseUrl('');
    expect(result.valid).toBe(false);
  });
});

describe('validateSettings', () => {
  it('returns valid for correct partial settings', () => {
    const result = validateSettings({
      defaultProvider: 'openai',
      compactionThresholds: {
        maxTurns: 50,
        maxTokenBudget: 8000,
        preserveRecentTurns: 10,
      },
      memoryRetrievalLimits: {
        maxResults: 10,
        minRelevanceScore: 0.5,
      },
    });
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it('aggregates multiple errors', () => {
    const result = validateSettings({
      defaultProvider: 'bad-vendor',
      compactionThresholds: {
        maxTurns: -1,
        maxTokenBudget: 0,
        preserveRecentTurns: 10,
      },
      memoryRetrievalLimits: {
        maxResults: 0,
        minRelevanceScore: 2.0,
      },
    });
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThanOrEqual(4);
  });

  it('validates only provided fields', () => {
    const result = validateSettings({ defaultProvider: 'gemini' });
    expect(result.valid).toBe(true);
  });
});
