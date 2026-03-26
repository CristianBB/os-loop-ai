import { describe, it, expect } from 'vitest';
import {
  computeBridgeRecommendation,
  type BridgeRecommendationInput,
} from '@/lib/bridge/recommendation/bridge-recommendation';

function makeInput(overrides: Partial<BridgeRecommendationInput> = {}): BridgeRecommendationInput {
  return {
    bridgeStatus: 'unknown',
    bridgeConnected: false,
    bridgeCapabilities: [],
    mcpServersWithIncompatibility: [],
    taskRequiresFilesystem: false,
    taskRequiresSchedulerPersistence: false,
    taskIsLongRunning: false,
    hasFilesystemHandlesGranted: false,
    ...overrides,
  };
}

describe('computeBridgeRecommendation', () => {
  it('returns required when MCP server is incompatible and bridge unavailable', () => {
    const result = computeBridgeRecommendation(makeInput({
      mcpServersWithIncompatibility: ['srv-stdio'],
      bridgeConnected: false,
      bridgeStatus: 'not_installed',
    }));
    expect(result.level).toBe('required');
    expect(result.reason).toContain('incompatible');
  });

  it('returns optional when MCP server is incompatible but bridge already connected', () => {
    const result = computeBridgeRecommendation(makeInput({
      mcpServersWithIncompatibility: ['srv-stdio'],
      bridgeConnected: true,
      bridgeStatus: 'available',
      bridgeCapabilities: ['mcp_proxy'],
    }));
    expect(result.level).toBe('optional');
    expect(result.reason).toContain('already');
  });

  it('returns recommended for long-running task without bridge awake capability', () => {
    const result = computeBridgeRecommendation(makeInput({
      taskIsLongRunning: true,
      bridgeConnected: false,
    }));
    expect(result.level).toBe('recommended');
    expect(result.reason).toContain('awake');
  });

  it('returns recommended for scheduler persistence without bridge', () => {
    const result = computeBridgeRecommendation(makeInput({
      taskRequiresSchedulerPersistence: true,
      bridgeConnected: false,
    }));
    expect(result.level).toBe('recommended');
    expect(result.reason).toContain('scheduler');
  });

  it('returns optional for filesystem task with existing browser handles', () => {
    const result = computeBridgeRecommendation(makeInput({
      taskRequiresFilesystem: true,
      hasFilesystemHandlesGranted: true,
    }));
    expect(result.level).toBe('optional');
    expect(result.reason).toContain('browser');
  });

  it('returns recommended for filesystem task without browser handles and no bridge', () => {
    const result = computeBridgeRecommendation(makeInput({
      taskRequiresFilesystem: true,
      hasFilesystemHandlesGranted: false,
      bridgeConnected: false,
    }));
    expect(result.level).toBe('recommended');
    expect(result.reason).toContain('filesystem');
  });

  it('returns optional by default when no special conditions', () => {
    const result = computeBridgeRecommendation(makeInput());
    expect(result.level).toBe('optional');
    expect(result.reason).toContain('not needed');
  });
});
