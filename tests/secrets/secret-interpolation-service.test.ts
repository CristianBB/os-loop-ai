import { describe, it, expect, vi } from 'vitest';
import {
  interpolateString,
  interpolateStringArray,
  interpolateRecord,
  containsPlaceholders,
  extractPlaceholderIds,
} from '@/lib/secrets/secret-interpolation-service';
import type { InterpolationDeps } from '@/lib/secrets/secret-interpolation-service';

function makeDeps(secrets: Record<string, string>): InterpolationDeps {
  return {
    decryptSecret: vi.fn(async (id: string) => {
      if (id in secrets) return secrets[id];
      throw new Error(`Secret not found: ${id}`);
    }),
  };
}

describe('containsPlaceholders', () => {
  it('returns false for plain text', () => {
    expect(containsPlaceholders('hello world')).toBe(false);
  });

  it('returns true when placeholder is present', () => {
    expect(containsPlaceholders('key=__OSL_SECRET[abc-123]__')).toBe(true);
  });

  it('returns false for partial placeholder syntax', () => {
    expect(containsPlaceholders('__OSL_SECRET[]__')).toBe(false);
  });

  it('returns true for multiple placeholders', () => {
    expect(containsPlaceholders('__OSL_SECRET[a]__ and __OSL_SECRET[b]__')).toBe(true);
  });
});

describe('extractPlaceholderIds', () => {
  it('returns empty array for text without placeholders', () => {
    expect(extractPlaceholderIds('no secrets here')).toEqual([]);
  });

  it('extracts single id', () => {
    expect(extractPlaceholderIds('token=__OSL_SECRET[sec-1]__')).toEqual(['sec-1']);
  });

  it('extracts multiple unique ids', () => {
    const ids = extractPlaceholderIds('__OSL_SECRET[a]__ __OSL_SECRET[b]__');
    expect(ids).toEqual(['a', 'b']);
  });

  it('deduplicates repeated ids', () => {
    const ids = extractPlaceholderIds('__OSL_SECRET[x]__ and __OSL_SECRET[x]__');
    expect(ids).toEqual(['x']);
  });
});

describe('interpolateString', () => {
  it('returns input unchanged when no placeholders exist', async () => {
    const deps = makeDeps({});
    const result = await interpolateString('plain text', deps);
    expect(result.resolved).toBe('plain text');
    expect(result.secretsUsed.size).toBe(0);
  });

  it('resolves a single placeholder', async () => {
    const deps = makeDeps({ 'sec-1': 'my-api-key' });
    const result = await interpolateString('token=__OSL_SECRET[sec-1]__', deps);
    expect(result.resolved).toBe('token=my-api-key');
    expect(result.secretsUsed.get('sec-1')).toBe('my-api-key');
    expect(result.secretsUsed.size).toBe(1);
  });

  it('resolves multiple different placeholders', async () => {
    const deps = makeDeps({ a: 'val-a', b: 'val-b' });
    const result = await interpolateString(
      '__OSL_SECRET[a]__:__OSL_SECRET[b]__',
      deps,
    );
    expect(result.resolved).toBe('val-a:val-b');
    expect(result.secretsUsed.size).toBe(2);
  });

  it('resolves repeated same placeholder with single decrypt call', async () => {
    const deps = makeDeps({ x: 'secret-x' });
    const result = await interpolateString(
      '__OSL_SECRET[x]__/__OSL_SECRET[x]__',
      deps,
    );
    expect(result.resolved).toBe('secret-x/secret-x');
    expect(result.secretsUsed.size).toBe(1);
    expect(deps.decryptSecret).toHaveBeenCalledTimes(1);
  });

  it('propagates error when secret not found', async () => {
    const deps = makeDeps({});
    await expect(
      interpolateString('__OSL_SECRET[missing]__', deps),
    ).rejects.toThrow('Secret not found: missing');
  });

  it('does not cause infinite loop on nested placeholder-like output', async () => {
    const deps = makeDeps({ a: '__OSL_SECRET[b]__' });
    const result = await interpolateString('__OSL_SECRET[a]__', deps);
    expect(result.resolved).toBe('__OSL_SECRET[b]__');
    expect(result.secretsUsed.size).toBe(1);
  });
});

describe('interpolateStringArray', () => {
  it('returns unchanged array when no placeholders', async () => {
    const deps = makeDeps({});
    const result = await interpolateStringArray(['plain', 'text'], deps);
    expect(result.resolved).toEqual(['plain', 'text']);
    expect(result.secretsUsed.size).toBe(0);
  });

  it('resolves placeholders across array elements', async () => {
    const deps = makeDeps({ a: 'val-a', b: 'val-b' });
    const result = await interpolateStringArray(
      ['--token', '__OSL_SECRET[a]__', '--key', '__OSL_SECRET[b]__'],
      deps,
    );
    expect(result.resolved).toEqual(['--token', 'val-a', '--key', 'val-b']);
    expect(result.secretsUsed.size).toBe(2);
  });

  it('accumulates secrets from all elements', async () => {
    const deps = makeDeps({ x: 'vx' });
    const result = await interpolateStringArray(
      ['__OSL_SECRET[x]__', 'plain', '__OSL_SECRET[x]__'],
      deps,
    );
    expect(result.resolved).toEqual(['vx', 'plain', 'vx']);
    expect(result.secretsUsed.size).toBe(1);
  });
});

describe('interpolateRecord', () => {
  it('returns unchanged record when no placeholders', async () => {
    const deps = makeDeps({});
    const result = await interpolateRecord({ PATH: '/usr/bin' }, deps);
    expect(result.resolved).toEqual({ PATH: '/usr/bin' });
    expect(result.secretsUsed.size).toBe(0);
  });

  it('resolves placeholders in values, not keys', async () => {
    const deps = makeDeps({ tok: 'secret-token' });
    const result = await interpolateRecord(
      { API_TOKEN: '__OSL_SECRET[tok]__', HOME: '/home/user' },
      deps,
    );
    expect(result.resolved).toEqual({
      API_TOKEN: 'secret-token',
      HOME: '/home/user',
    });
    expect(result.secretsUsed.get('tok')).toBe('secret-token');
  });

  it('accumulates secrets from multiple values', async () => {
    const deps = makeDeps({ a: 'va', b: 'vb' });
    const result = await interpolateRecord(
      { K1: '__OSL_SECRET[a]__', K2: '__OSL_SECRET[b]__' },
      deps,
    );
    expect(result.secretsUsed.size).toBe(2);
  });
});
