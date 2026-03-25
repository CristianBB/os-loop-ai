import { describe, it, expect } from 'vitest';
import { MIGRATIONS } from '@/lib/db/migrations';

describe('MIGRATIONS', () => {
  it('exports a migrations record with version 3 (unified skills migration)', () => {
    expect(MIGRATIONS).toBeDefined();
    expect(typeof MIGRATIONS).toBe('object');
    expect(Object.keys(MIGRATIONS)).toHaveLength(1);
    expect(MIGRATIONS[3]).toBeDefined();
    expect(typeof MIGRATIONS[3]).toBe('function');
  });
});
