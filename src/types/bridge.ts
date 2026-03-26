/**
 * Bridge capability routing types.
 *
 * These types control how the runtime decides whether to use
 * browser-native implementations or bridge-backed implementations
 * for each capability domain.
 */

/**
 * Per-capability preference for routing through bridge or browser.
 *
 * - 'prefer_bridge': use bridge when available, fall back to browser
 * - 'auto': use browser first, fall back to bridge on failure or incompatibility
 * - 'prefer_browser': always use browser, never fall back to bridge
 */
export type BridgeCapabilityPreference = 'prefer_bridge' | 'auto' | 'prefer_browser';

/**
 * Per-domain bridge capability preferences.
 */
export interface BridgeCapabilityPreferences {
  readonly mcp: BridgeCapabilityPreference;
  readonly awake: BridgeCapabilityPreference;
  readonly scheduler: BridgeCapabilityPreference;
  readonly filesystem: BridgeCapabilityPreference;
}

/**
 * Default bridge capability preferences — auto for all domains.
 */
export const DEFAULT_BRIDGE_CAPABILITY_PREFERENCES: BridgeCapabilityPreferences = {
  mcp: 'auto',
  awake: 'auto',
  scheduler: 'auto',
  filesystem: 'auto',
} as const;
