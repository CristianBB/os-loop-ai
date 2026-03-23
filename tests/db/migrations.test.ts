import { describe, it, expect } from 'vitest';
import { MIGRATIONS } from '@/lib/db/migrations';

describe('MIGRATIONS', () => {
  it('exports an empty migrations record (first deployment, no migrations needed)', () => {
    expect(MIGRATIONS).toBeDefined();
    expect(typeof MIGRATIONS).toBe('object');
    expect(Object.keys(MIGRATIONS)).toHaveLength(0);
  });
});
