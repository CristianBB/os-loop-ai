import { describe, it, expect } from 'vitest';
import { MIGRATIONS } from '@/lib/db/migrations';

describe('MIGRATIONS', () => {
  it('exports a migrations record', () => {
    expect(MIGRATIONS).toBeDefined();
    expect(typeof MIGRATIONS).toBe('object');
  });

  it('has no migration for version 1 (initial schema)', () => {
    expect(MIGRATIONS[1]).toBeUndefined();
  });

  it('has a migration for version 2 (conversation schema update)', () => {
    expect(MIGRATIONS[2]).toBeDefined();
    expect(typeof MIGRATIONS[2]).toBe('function');
  });
});
