import { describe, it, expect } from 'vitest';
import { generateId, now } from '@/lib/agent/id';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe('generateId', () => {
  it('returns a valid UUID format', () => {
    const id = generateId();
    expect(id).toMatch(UUID_REGEX);
  });

  it('has version nibble 7', () => {
    const id = generateId();
    // Version is the 13th character (index 14 after hyphens: positions 8,13 are hyphens)
    // Format: xxxxxxxx-xxxx-Vxxx-yxxx-xxxxxxxxxxxx
    const versionChar = id.split('-')[2][0];
    expect(versionChar).toBe('7');
  });

  it('has valid variant nibble (8, 9, a, or b)', () => {
    const id = generateId();
    const variantChar = id.split('-')[3][0];
    expect(['8', '9', 'a', 'b']).toContain(variantChar);
  });

  it('produces lexicographically ordered IDs for sequential calls', () => {
    const id1 = generateId();
    const id2 = generateId();
    expect(id2 >= id1).toBe(true);
  });

  it('produces unique IDs', () => {
    const ids = new Set(Array.from({ length: 100 }, () => generateId()));
    expect(ids.size).toBe(100);
  });
});

describe('now', () => {
  it('returns a valid ISO 8601 string', () => {
    const timestamp = now();
    expect(() => new Date(timestamp)).not.toThrow();
    expect(new Date(timestamp).toISOString()).toBe(timestamp);
  });

  it('returns a recent timestamp', () => {
    const before = Date.now();
    const timestamp = now();
    const after = Date.now();
    const parsed = new Date(timestamp).getTime();
    expect(parsed).toBeGreaterThanOrEqual(before);
    expect(parsed).toBeLessThanOrEqual(after);
  });
});
