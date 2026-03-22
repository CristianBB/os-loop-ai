import { describe, it, expect, beforeEach } from 'vitest';
import { checkSkillCompatibility } from '@/lib/skills/skill-compatibility-service';
import { createToolRegistry } from '@/lib/tools/tool-registry';
import type { ToolRegistry } from '@/lib/tools/tool-registry';
import { makeSkillManifest, resetSkillIdCounter } from './skill-test-helpers';
import { makeStubToolHandler, makeToolManifest, resetToolIdCounter } from '../tools/tools-test-helpers';

describe('checkSkillCompatibility', () => {
  let toolRegistry: ToolRegistry;

  beforeEach(() => {
    resetSkillIdCounter();
    resetToolIdCounter();
    toolRegistry = createToolRegistry();
  });

  it('returns compatible when all tools available', () => {
    const manifest = makeToolManifest({ name: 'needed_tool' });
    toolRegistry.register(makeStubToolHandler(manifest));
    const result = checkSkillCompatibility(
      { toolRegistry },
      makeSkillManifest(),
      [manifest.id],
    );
    expect(result.compatible).toBe(true);
    expect(result.issues).toHaveLength(0);
  });

  it('returns incompatible when tool missing', () => {
    const result = checkSkillCompatibility(
      { toolRegistry },
      makeSkillManifest(),
      ['nonexistent-tool'],
    );
    expect(result.compatible).toBe(false);
    expect(result.issues.some((i) => i.includes('nonexistent-tool'))).toBe(true);
  });

  it('returns incompatible when compatibility requirement unmet', () => {
    const result = checkSkillCompatibility(
      { toolRegistry },
      makeSkillManifest({ compatibilityRequirements: ['fantasy-api'] }),
      [],
    );
    expect(result.compatible).toBe(false);
    expect(result.issues.some((i) => i.includes('fantasy-api'))).toBe(true);
  });

  it('returns compatible with empty requirements', () => {
    const result = checkSkillCompatibility(
      { toolRegistry },
      makeSkillManifest({ compatibilityRequirements: [] }),
      [],
    );
    expect(result.compatible).toBe(true);
  });

  it('lists all missing items in issues array', () => {
    const result = checkSkillCompatibility(
      { toolRegistry },
      makeSkillManifest({ compatibilityRequirements: ['missing-api-1', 'missing-api-2'] }),
      ['missing-tool-1', 'missing-tool-2'],
    );
    expect(result.compatible).toBe(false);
    expect(result.issues).toHaveLength(4);
  });
});
