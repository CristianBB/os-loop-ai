import { describe, it, expect } from 'vitest';
import type { SkillPlatformDeps } from '@/lib/skills/skill-platform-service';
import {
  resolveCurrentPlatform,
  checkPlatformCompatibility,
  checkBridgeRequirement,
  parseBrowserPlatform,
} from '@/lib/skills/skill-platform-service';

function makePlatformDeps(overrides: Partial<SkillPlatformDeps> = {}): SkillPlatformDeps {
  return {
    getBridgeActivationState: () => 'not_configured',
    getBridgePlatform: () => null,
    getBrowserPlatform: () => null,
    getBridgeCapabilities: () => [],
    ...overrides,
  };
}

describe('parseBrowserPlatform', () => {
  it('detects macos from userAgent', () => {
    expect(parseBrowserPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'MacIntel')).toBe('macos');
  });

  it('detects windows from userAgent', () => {
    expect(parseBrowserPlatform('Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'Win32')).toBe('windows');
  });

  it('detects linux from userAgent', () => {
    expect(parseBrowserPlatform('Mozilla/5.0 (X11; Linux x86_64)', 'Linux x86_64')).toBe('linux');
  });

  it('detects macos from platform string', () => {
    expect(parseBrowserPlatform('', 'MacIntel')).toBe('macos');
  });

  it('returns null for unknown platform', () => {
    expect(parseBrowserPlatform('', '')).toBeNull();
  });
});

describe('resolveCurrentPlatform', () => {
  it('returns bridge platform when bridge is connected', () => {
    const deps = makePlatformDeps({
      getBridgeActivationState: () => 'connected',
      getBridgePlatform: () => 'macos',
      getBrowserPlatform: () => 'linux',
    });
    expect(resolveCurrentPlatform(deps)).toBe('macos');
  });

  it('falls back to browser platform when bridge is disconnected', () => {
    const deps = makePlatformDeps({
      getBridgeActivationState: () => 'disconnected',
      getBridgePlatform: () => null,
      getBrowserPlatform: () => 'windows',
    });
    expect(resolveCurrentPlatform(deps)).toBe('windows');
  });

  it('falls back to browser platform when bridge is not configured', () => {
    const deps = makePlatformDeps({
      getBridgeActivationState: () => 'not_configured',
      getBridgePlatform: () => null,
      getBrowserPlatform: () => 'linux',
    });
    expect(resolveCurrentPlatform(deps)).toBe('linux');
  });

  it('returns null when both sources are unavailable', () => {
    const deps = makePlatformDeps();
    expect(resolveCurrentPlatform(deps)).toBeNull();
  });
});

describe('checkPlatformCompatibility', () => {
  it('returns compatible when supportedPlatforms is undefined', () => {
    const deps = makePlatformDeps({ getBrowserPlatform: () => 'macos' });
    const result = checkPlatformCompatibility(deps, undefined);
    expect(result.compatible).toBe(true);
    expect(result.issue).toBeNull();
  });

  it('returns compatible when supportedPlatforms is empty (all platforms)', () => {
    const deps = makePlatformDeps({ getBrowserPlatform: () => 'macos' });
    const result = checkPlatformCompatibility(deps, []);
    expect(result.compatible).toBe(true);
    expect(result.issue).toBeNull();
  });

  it('returns compatible when current platform is in the list', () => {
    const deps = makePlatformDeps({
      getBridgeActivationState: () => 'connected',
      getBridgePlatform: () => 'macos',
    });
    const result = checkPlatformCompatibility(deps, ['macos', 'linux']);
    expect(result.compatible).toBe(true);
    expect(result.currentPlatform).toBe('macos');
  });

  it('returns incompatible when current platform is not in the list', () => {
    const deps = makePlatformDeps({
      getBridgeActivationState: () => 'connected',
      getBridgePlatform: () => 'windows',
    });
    const result = checkPlatformCompatibility(deps, ['macos']);
    expect(result.compatible).toBe(false);
    expect(result.currentPlatform).toBe('windows');
    expect(result.issue).toContain('windows');
    expect(result.issue).toContain('macos');
  });

  it('returns compatible when platform cannot be determined (graceful)', () => {
    const deps = makePlatformDeps();
    const result = checkPlatformCompatibility(deps, ['macos']);
    expect(result.compatible).toBe(true);
    expect(result.currentPlatform).toBeNull();
    expect(result.issue).toBeNull();
  });
});

describe('checkBridgeRequirement', () => {
  it('returns met for undefined bridgeRequirement', () => {
    const deps = makePlatformDeps();
    const result = checkBridgeRequirement(deps, undefined);
    expect(result.status).toBe('met');
    expect(result.issue).toBeNull();
  });

  it('returns met for "never" bridgeRequirement', () => {
    const deps = makePlatformDeps();
    const result = checkBridgeRequirement(deps, 'never');
    expect(result.status).toBe('met');
    expect(result.issue).toBeNull();
  });

  it('returns met for "optional" when bridge is connected', () => {
    const deps = makePlatformDeps({
      getBridgeActivationState: () => 'connected',
    });
    const result = checkBridgeRequirement(deps, 'optional');
    expect(result.status).toBe('met');
    expect(result.issue).toBeNull();
  });

  it('returns warning for "optional" when bridge is disconnected', () => {
    const deps = makePlatformDeps({
      getBridgeActivationState: () => 'disconnected',
    });
    const result = checkBridgeRequirement(deps, 'optional');
    expect(result.status).toBe('warning');
    expect(result.issue).toContain('bridge');
  });

  it('returns warning for "optional" when bridge is not configured', () => {
    const deps = makePlatformDeps({
      getBridgeActivationState: () => 'not_configured',
    });
    const result = checkBridgeRequirement(deps, 'optional');
    expect(result.status).toBe('warning');
    expect(result.issue).toContain('bridge');
  });

  it('returns met for "required" when bridge is connected', () => {
    const deps = makePlatformDeps({
      getBridgeActivationState: () => 'connected',
    });
    const result = checkBridgeRequirement(deps, 'required');
    expect(result.status).toBe('met');
    expect(result.issue).toBeNull();
  });

  it('returns blocked for "required" when bridge is disconnected', () => {
    const deps = makePlatformDeps({
      getBridgeActivationState: () => 'disconnected',
    });
    const result = checkBridgeRequirement(deps, 'required');
    expect(result.status).toBe('blocked');
    expect(result.issue).toContain('bridge');
    expect(result.issue).toContain('requires');
  });

  it('returns blocked for "required" when bridge is not configured', () => {
    const deps = makePlatformDeps({
      getBridgeActivationState: () => 'not_configured',
    });
    const result = checkBridgeRequirement(deps, 'required');
    expect(result.status).toBe('blocked');
    expect(result.issue).toContain('bridge');
  });
});
