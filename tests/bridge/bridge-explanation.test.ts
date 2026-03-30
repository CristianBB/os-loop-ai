import { describe, it, expect } from 'vitest';
import { BRIDGE_EXPLANATION } from '@/lib/bridge/bridge-explanation';

describe('BRIDGE_EXPLANATION', () => {
  describe('recipeInstallNote', () => {
    it('exists and is a non-empty string', () => {
      expect(typeof BRIDGE_EXPLANATION.recipeInstallNote).toBe('string');
      expect(BRIDGE_EXPLANATION.recipeInstallNote.length).toBeGreaterThan(0);
    });

    it('mentions recipe and curated', () => {
      expect(BRIDGE_EXPLANATION.recipeInstallNote).toMatch(/recipe/i);
      expect(BRIDGE_EXPLANATION.recipeInstallNote).toMatch(/curated/i);
    });

    it('mentions authorization', () => {
      expect(BRIDGE_EXPLANATION.recipeInstallNote).toMatch(/authoriz/i);
    });
  });

  describe('customInstallNote', () => {
    it('exists and is a non-empty string', () => {
      expect(typeof BRIDGE_EXPLANATION.customInstallNote).toBe('string');
      expect(BRIDGE_EXPLANATION.customInstallNote.length).toBeGreaterThan(0);
    });

    it('mentions custom and agent-proposed', () => {
      expect(BRIDGE_EXPLANATION.customInstallNote).toMatch(/custom/i);
      expect(BRIDGE_EXPLANATION.customInstallNote).toMatch(/agent/i);
    });

    it('mentions authorization or approval', () => {
      expect(BRIDGE_EXPLANATION.customInstallNote).toMatch(/authoriz|approval/i);
    });
  });
});
