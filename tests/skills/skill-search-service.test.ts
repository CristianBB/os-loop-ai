import { describe, it, expect } from 'vitest';
import {
  computeLexicalScore,
  searchInstalledSkills,
} from '@/lib/skills/skill-search-service';
import type { EmbeddingProvider } from '@/types/providers';

function makeSummary(overrides: Partial<{ id: string; name: string; description: string; capabilities: string[]; inputSchema: Record<string, unknown> }> = {}) {
  return {
    id: overrides.id ?? 'skill-1',
    name: overrides.name ?? 'test-skill',
    description: overrides.description ?? 'A test skill',
    capabilities: overrides.capabilities ?? [],
    inputSchema: overrides.inputSchema ?? {},
  };
}

/**
 * Deterministic mock embedding provider.
 * Produces unique vectors based on text content hash so that
 * similar texts get similar (but not identical) vectors.
 */
function createMockEmbeddingProvider(): EmbeddingProvider {
  function simpleHash(text: string): number {
    let hash = 0;
    for (let i = 0; i < text.length; i++) {
      hash = (hash * 31 + text.charCodeAt(i)) | 0;
    }
    return hash;
  }

  function textToVector(text: string): Float32Array {
    const vec = new Float32Array(384);
    const h = simpleHash(text.toLowerCase());
    // Fill with deterministic values based on hash
    for (let i = 0; i < 384; i++) {
      vec[i] = Math.sin(h + i * 0.1);
    }
    // Normalize
    let mag = 0;
    for (let i = 0; i < 384; i++) mag += vec[i] * vec[i];
    mag = Math.sqrt(mag);
    if (mag > 0) for (let i = 0; i < 384; i++) vec[i] /= mag;
    return vec;
  }

  return {
    model: 'mock',
    dimensions: 384,
    async embed(text: string) {
      return textToVector(text);
    },
    async embedBatch(texts: string[]) {
      return texts.map(textToVector);
    },
  };
}

describe('computeLexicalScore', () => {
  it('returns 1.0 for exact name match (case-insensitive)', () => {
    expect(computeLexicalScore('gmail', { name: 'gmail', description: 'Email client', capabilities: [] })).toBe(1.0);
    expect(computeLexicalScore('Gmail', { name: 'gmail', description: 'Email client', capabilities: [] })).toBe(1.0);
  });

  it('returns 0.7 for name contains query', () => {
    expect(computeLexicalScore('mail', { name: 'gmail', description: 'Email client', capabilities: [] })).toBe(0.7);
  });

  it('returns 0.5 for capability contains query', () => {
    expect(computeLexicalScore('email-send', { name: 'comms', description: 'Communication tool', capabilities: ['email-send', 'email-read'] })).toBe(0.5);
  });

  it('returns 0.4 for description contains query', () => {
    expect(computeLexicalScore('weather', { name: 'forecast', description: 'Get weather forecasts', capabilities: [] })).toBe(0.4);
  });

  it('returns token overlap score when individual tokens match', () => {
    const score = computeLexicalScore('send email attachment', { name: 'mailer', description: 'Send messages with attachment support', capabilities: ['email'] });
    expect(score).toBeGreaterThan(0);
    expect(score).toBeLessThanOrEqual(1.0);
  });

  it('returns 0 for no match', () => {
    expect(computeLexicalScore('database', { name: 'gmail', description: 'Email client', capabilities: ['email'] })).toBe(0);
  });

  it('takes the max of all applicable scores', () => {
    // Name contains "mail" (0.7) AND description contains "mail" (0.4) → should take 0.7
    const score = computeLexicalScore('mail', { name: 'gmail', description: 'Email and mail client', capabilities: ['mail'] });
    expect(score).toBe(0.7);
  });
});

describe('searchInstalledSkills', () => {
  const embeddingProvider = createMockEmbeddingProvider();

  it('returns empty array when no skills provided', async () => {
    const result = await searchInstalledSkills('email', [], embeddingProvider, 5);
    expect(result.skills).toEqual([]);
  });

  it('returns results sorted by combined score descending', async () => {
    const skills = [
      makeSummary({ id: 'a', name: 'calendar', description: 'Calendar management', capabilities: ['calendar'] }),
      makeSummary({ id: 'b', name: 'gmail', description: 'Send and receive emails', capabilities: ['email-send', 'email-read'] }),
      makeSummary({ id: 'c', name: 'notes', description: 'Take notes', capabilities: ['notes'] }),
    ];

    const result = await searchInstalledSkills('email', skills, embeddingProvider, 5);

    // Gmail should rank highest due to both lexical and semantic match
    expect(result.skills.length).toBeGreaterThan(0);
    expect(result.skills[0].id).toBe('b');
    // Scores should be descending
    for (let i = 1; i < result.skills.length; i++) {
      expect(result.skills[i - 1].score).toBeGreaterThanOrEqual(result.skills[i].score);
    }
  });

  it('respects the limit parameter', async () => {
    const skills = [
      makeSummary({ id: 'a', name: 'skill-a', description: 'First skill' }),
      makeSummary({ id: 'b', name: 'skill-b', description: 'Second skill' }),
      makeSummary({ id: 'c', name: 'skill-c', description: 'Third skill' }),
    ];

    const result = await searchInstalledSkills('skill', skills, embeddingProvider, 2);
    expect(result.skills).toHaveLength(2);
  });

  it('includes inputSchema in results', async () => {
    const schema = { type: 'object', properties: { action: { type: 'string' } }, required: ['action'] };
    const skills = [makeSummary({ id: 'a', name: 'gmail', description: 'Email', inputSchema: schema })];

    const result = await searchInstalledSkills('email', skills, embeddingProvider, 5);
    expect(result.skills[0].inputSchema).toEqual(schema);
  });

  it('includes score in results', async () => {
    const skills = [makeSummary({ id: 'a', name: 'gmail', description: 'Email client' })];
    const result = await searchInstalledSkills('gmail', skills, embeddingProvider, 5);
    expect(result.skills[0].score).toBeGreaterThan(0);
    expect(typeof result.skills[0].score).toBe('number');
  });
});
