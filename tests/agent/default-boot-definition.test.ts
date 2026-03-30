import { describe, it, expect } from 'vitest';
import { DEFAULT_BOOT_STEPS } from '@/lib/agent/defaults/default-boot-definition';

describe('DEFAULT_BOOT_STEPS', () => {
  it('has exactly 6 steps', () => {
    expect(DEFAULT_BOOT_STEPS).toHaveLength(6);
  });

  it('steps are ordered 1 through 6', () => {
    const orders = DEFAULT_BOOT_STEPS.map((s) => s.order);
    expect(orders).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('has the expected step names in order', () => {
    const names = DEFAULT_BOOT_STEPS.map((s) => s.name);
    expect(names).toEqual([
      'load_documents',
      'reconcile_core_documents',
      'hydrate_memory',
      'initialize_registries',
      'reconcile_scheduler',
      'prepare_sync_state',
    ]);
  });

  it('each step has an execute function', () => {
    for (const step of DEFAULT_BOOT_STEPS) {
      expect(typeof step.execute).toBe('function');
    }
  });
});
