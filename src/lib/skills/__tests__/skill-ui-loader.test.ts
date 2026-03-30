import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  loadSkillUIModule,
  getSkillViewComponent,
  clearSkillUIModuleCache,
} from '../skill-ui-loader';

// Mock URL.createObjectURL and URL.revokeObjectURL for JSDOM
const mockCreateObjectURL = vi.fn().mockReturnValue('blob:mock-url');
const mockRevokeObjectURL = vi.fn();
globalThis.URL.createObjectURL = mockCreateObjectURL;
globalThis.URL.revokeObjectURL = mockRevokeObjectURL;

describe('skill-ui-loader', () => {
  beforeEach(() => {
    clearSkillUIModuleCache();
    vi.clearAllMocks();
  });

  describe('getSkillViewComponent', () => {
    it('returns a function export as a component', () => {
      const TestComponent = () => null;
      const mod = { TestComponent };
      expect(getSkillViewComponent(mod, 'TestComponent')).toBe(TestComponent);
    });

    it('returns null for non-function exports', () => {
      const mod = { notAComponent: 'string-value' };
      expect(getSkillViewComponent(mod, 'notAComponent')).toBeNull();
    });

    it('returns null for missing exports', () => {
      const mod = {};
      expect(getSkillViewComponent(mod, 'Missing')).toBeNull();
    });
  });

  describe('clearSkillUIModuleCache', () => {
    it('does not throw when cache is empty', () => {
      expect(() => clearSkillUIModuleCache()).not.toThrow();
    });
  });
});
