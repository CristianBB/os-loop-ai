/**
 * OAuth environment detection and capability enforcement.
 *
 * Distinguishes between production browser, development browser, server,
 * and test environments to enforce environment-appropriate OAuth flow
 * constraints.
 */

import { OAuthUnsupportedEnvironmentError } from './oauth-errors';

export type OAuthEnvironment = 'browser-production' | 'browser-development' | 'server' | 'test';

export interface OAuthEnvironmentCapabilities {
  supportsPopup: boolean;
  supportsSameWindowRedirect: boolean;
  supportsLocalhostRedirect: boolean;
  origin: string;
}

const CAPABILITIES: Record<OAuthEnvironment, Omit<OAuthEnvironmentCapabilities, 'origin'>> = {
  'browser-production': {
    supportsPopup: true,
    supportsSameWindowRedirect: true,
    supportsLocalhostRedirect: false,
  },
  'browser-development': {
    supportsPopup: true,
    supportsSameWindowRedirect: true,
    supportsLocalhostRedirect: true,
  },
  server: {
    supportsPopup: false,
    supportsSameWindowRedirect: false,
    supportsLocalhostRedirect: false,
  },
  test: {
    supportsPopup: true,
    supportsSameWindowRedirect: true,
    supportsLocalhostRedirect: true,
  },
};

/**
 * Detects the current OAuth runtime environment.
 */
export function detectOAuthEnvironment(): OAuthEnvironment {
  // Check test mode first (vitest sets this)
  if (typeof import.meta !== 'undefined' && import.meta.env?.MODE === 'test') {
    return 'test';
  }

  // Server environment (no window)
  if (typeof window === 'undefined') {
    return 'server';
  }

  // Browser environments
  const hostname = window.location.hostname;
  if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]') {
    return 'browser-development';
  }

  return 'browser-production';
}

/**
 * Returns the capability set for a given environment.
 */
export function getEnvironmentCapabilities(env: OAuthEnvironment): OAuthEnvironmentCapabilities {
  const caps = CAPABILITIES[env];
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return { ...caps, origin };
}

/**
 * Asserts that the given capability is supported in the specified (or detected) environment.
 *
 * @throws {OAuthUnsupportedEnvironmentError} if the capability is not supported
 */
export function assertEnvironmentSupports(
  capability: keyof OAuthEnvironmentCapabilities,
  env?: OAuthEnvironment,
): void {
  const resolvedEnv = env ?? detectOAuthEnvironment();
  const caps = getEnvironmentCapabilities(resolvedEnv);

  if (!caps[capability]) {
    throw new OAuthUnsupportedEnvironmentError(
      resolvedEnv,
      `Capability "${capability}" is not supported in this environment`,
    );
  }
}
