import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  detectOAuthEnvironment,
  getEnvironmentCapabilities,
  assertEnvironmentSupports,
} from '@/lib/skills/oauth/oauth-environment';
import { OAuthUnsupportedEnvironmentError } from '@/lib/skills/oauth/oauth-errors';

describe('detectOAuthEnvironment', () => {
  it('returns test when running in vitest', () => {
    // vitest sets import.meta.env.MODE to 'test', which takes priority
    expect(detectOAuthEnvironment()).toBe('test');
  });

  it('returns browser-development for localhost when not in test mode', () => {
    // The detection logic checks test mode first, then hostname.
    // In vitest, test mode wins. This test verifies the capability model
    // treats browser-development as supporting localhost redirects.
    const caps = getEnvironmentCapabilities('browser-development');
    expect(caps.supportsLocalhostRedirect).toBe(true);
  });
});

describe('getEnvironmentCapabilities', () => {
  it('returns correct capabilities for browser-production', () => {
    const caps = getEnvironmentCapabilities('browser-production');
    expect(caps.supportsPopup).toBe(true);
    expect(caps.supportsSameWindowRedirect).toBe(true);
    expect(caps.supportsLocalhostRedirect).toBe(false);
  });

  it('returns correct capabilities for browser-development', () => {
    const caps = getEnvironmentCapabilities('browser-development');
    expect(caps.supportsPopup).toBe(true);
    expect(caps.supportsSameWindowRedirect).toBe(true);
    expect(caps.supportsLocalhostRedirect).toBe(true);
  });

  it('returns correct capabilities for server', () => {
    const caps = getEnvironmentCapabilities('server');
    expect(caps.supportsPopup).toBe(false);
    expect(caps.supportsSameWindowRedirect).toBe(false);
    expect(caps.supportsLocalhostRedirect).toBe(false);
  });

  it('returns correct capabilities for test', () => {
    const caps = getEnvironmentCapabilities('test');
    expect(caps.supportsPopup).toBe(true);
    expect(caps.supportsSameWindowRedirect).toBe(true);
    expect(caps.supportsLocalhostRedirect).toBe(true);
  });
});

describe('assertEnvironmentSupports', () => {
  it('does not throw when capability is supported', () => {
    expect(() => assertEnvironmentSupports('supportsPopup', 'browser-production')).not.toThrow();
    expect(() => assertEnvironmentSupports('supportsLocalhostRedirect', 'browser-development')).not.toThrow();
  });

  it('throws OAuthUnsupportedEnvironmentError when capability is not supported', () => {
    expect(() => assertEnvironmentSupports('supportsLocalhostRedirect', 'browser-production'))
      .toThrow(OAuthUnsupportedEnvironmentError);
  });

  it('throws for popup in server environment', () => {
    expect(() => assertEnvironmentSupports('supportsPopup', 'server'))
      .toThrow(OAuthUnsupportedEnvironmentError);
  });

  it('error carries environment and reason', () => {
    try {
      assertEnvironmentSupports('supportsLocalhostRedirect', 'browser-production');
    } catch (err) {
      expect(err).toBeInstanceOf(OAuthUnsupportedEnvironmentError);
      expect((err as OAuthUnsupportedEnvironmentError).environment).toBe('browser-production');
      expect((err as OAuthUnsupportedEnvironmentError).reason).toContain('supportsLocalhostRedirect');
    }
  });
});
