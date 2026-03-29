import { describe, it, expect } from 'vitest';
import { MIGRATIONS } from '@/lib/db/migrations';

describe('MIGRATIONS', () => {
  it('exports a migrations record with version 3, 5, and 12', () => {
    expect(MIGRATIONS).toBeDefined();
    expect(typeof MIGRATIONS).toBe('object');
    expect(Object.keys(MIGRATIONS)).toHaveLength(3);
    expect(MIGRATIONS[3]).toBeDefined();
    expect(typeof MIGRATIONS[3]).toBe('function');
    expect(MIGRATIONS[5]).toBeDefined();
    expect(typeof MIGRATIONS[5]).toBe('function');
    expect(MIGRATIONS[12]).toBeDefined();
    expect(typeof MIGRATIONS[12]).toBe('function');
  });
});
