import { describe, it, expect, beforeEach } from 'vitest';
import { checkSkillCompatibility } from '@/lib/skills/skill-compatibility-service';
import { createToolRegistry } from '@/lib/tools/tool-registry';
import type { ToolRegistry } from '@/lib/tools/tool-registry';
import type { SkillPlatformDeps } from '@/lib/skills/skill-platform-service';
import { makeSkillManifest, resetSkillIdCounter } from './skill-test-helpers';
import { makeStubToolHandler, makeToolManifest, resetToolIdCounter } from '../tools/tools-test-helpers';

function makePlatformDeps(overrides: Partial<SkillPlatformDeps> = {}): SkillPlatformDeps {
  return {
    getBridgeActivationState: () => 'not_configured',
    getBridgePlatform: () => null,
    getBrowserPlatform: () => null,
    getBridgeCapabilities: () => [],
    ...overrides,
  };
}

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

  it('returns empty warnings when no platformDeps provided', () => {
    const result = checkSkillCompatibility(
      { toolRegistry },
      makeSkillManifest(),
      [],
    );
    expect(result.warnings).toHaveLength(0);
  });

  describe('with platformDeps', () => {
    it('returns incompatible when platform is not supported', () => {
      const platformDeps = makePlatformDeps({
        getBridgeActivationState: () => 'connected',
        getBridgePlatform: () => 'windows',
      });
      const result = checkSkillCompatibility(
        { toolRegistry, platformDeps },
        makeSkillManifest({ supportedPlatforms: ['macos'] }),
        [],
      );
      expect(result.compatible).toBe(false);
      expect(result.issues.some((i) => i.includes('windows'))).toBe(true);
    });

    it('returns incompatible when bridge is required but not connected', () => {
      const platformDeps = makePlatformDeps({
        getBridgeActivationState: () => 'not_configured',
      });
      const result = checkSkillCompatibility(
        { toolRegistry, platformDeps },
        makeSkillManifest({ bridgeRequirement: 'required' }),
        [],
      );
      expect(result.compatible).toBe(false);
      expect(result.issues.some((i) => i.includes('Bridge'))).toBe(true);
    });

    it('returns compatible with warning when bridge is optional and disconnected', () => {
      const platformDeps = makePlatformDeps({
        getBridgeActivationState: () => 'disconnected',
      });
      const result = checkSkillCompatibility(
        { toolRegistry, platformDeps },
        makeSkillManifest({ bridgeRequirement: 'optional' }),
        [],
      );
      expect(result.compatible).toBe(true);
      expect(result.warnings).toHaveLength(1);
      expect(result.warnings[0]).toContain('bridge');
    });

    it('returns compatible when no platform or bridge restrictions', () => {
      const platformDeps = makePlatformDeps({
        getBridgeActivationState: () => 'connected',
        getBridgePlatform: () => 'macos',
      });
      const result = checkSkillCompatibility(
        { toolRegistry, platformDeps },
        makeSkillManifest(),
        [],
      );
      expect(result.compatible).toBe(true);
      expect(result.issues).toHaveLength(0);
      expect(result.warnings).toHaveLength(0);
    });
  });

  describe('bridge capability requirements', () => {
    it('marks skill compatible when bridge is connected with required capability', () => {
      const platformDeps = makePlatformDeps({
        getBridgeActivationState: () => 'connected',
        getBridgePlatform: () => 'macos',
        getBridgeCapabilities: () => ['system_tools', 'system_info', 'tool_install_recipes'],
      });
      const result = checkSkillCompatibility(
        { toolRegistry, platformDeps },
        makeSkillManifest({ compatibilityRequirements: ['system_tools'] }),
        [],
      );
      expect(result.compatible).toBe(true);
      expect(result.issues).toHaveLength(0);
    });

    it('marks skill incompatible when bridge is not connected', () => {
      const platformDeps = makePlatformDeps({
        getBridgeActivationState: () => 'not_configured',
        getBridgeCapabilities: () => [],
      });
      const result = checkSkillCompatibility(
        { toolRegistry, platformDeps },
        makeSkillManifest({ compatibilityRequirements: ['system_tools'] }),
        [],
      );
      expect(result.compatible).toBe(false);
      expect(result.issues.some((i) => i.includes('system_tools') && i.includes('not connected'))).toBe(true);
    });

    it('marks skill incompatible when bridge connected but lacks capability', () => {
      const platformDeps = makePlatformDeps({
        getBridgeActivationState: () => 'connected',
        getBridgePlatform: () => 'macos',
        getBridgeCapabilities: () => ['health', 'version'],
      });
      const result = checkSkillCompatibility(
        { toolRegistry, platformDeps },
        makeSkillManifest({ compatibilityRequirements: ['system_tools'] }),
        [],
      );
      expect(result.compatible).toBe(false);
      expect(result.issues.some((i) => i.includes('does not support capability'))).toBe(true);
    });

    it('treats unknown requirements as unknown, not as bridge capabilities', () => {
      const platformDeps = makePlatformDeps({
        getBridgeActivationState: () => 'connected',
        getBridgePlatform: () => 'macos',
        getBridgeCapabilities: () => ['system_tools'],
      });
      const result = checkSkillCompatibility(
        { toolRegistry, platformDeps },
        makeSkillManifest({ compatibilityRequirements: ['fantasy_capability'] }),
        [],
      );
      expect(result.compatible).toBe(false);
      expect(result.issues.some((i) => i.includes('Unknown'))).toBe(true);
    });
  });
});
