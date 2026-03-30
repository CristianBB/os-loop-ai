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
    taskIsLongRunning: false,
    hasFilesystemHandlesGranted: false,
    taskRequiresToolInstall: false,
    taskRequiresCommandExecution: false,
    taskRequiresLocalToolDiscovery: false,
    taskRequiresOsDetection: false,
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

  it('returns required when task requires tool install and bridge not connected', () => {
    const result = computeBridgeRecommendation(makeInput({
      taskRequiresToolInstall: true,
      bridgeConnected: false,
    }));
    expect(result.level).toBe('required');
    expect(result.reason).toContain('installation');
  });

  it('returns required when task requires tool install and bridge lacks system_tools', () => {
    const result = computeBridgeRecommendation(makeInput({
      taskRequiresToolInstall: true,
      bridgeConnected: true,
      bridgeStatus: 'available',
      bridgeCapabilities: ['mcp_proxy'],
    }));
    expect(result.level).toBe('required');
    expect(result.reason).toContain('system_tools');
  });

  it('returns required when task requires command execution and bridge not connected', () => {
    const result = computeBridgeRecommendation(makeInput({
      taskRequiresCommandExecution: true,
      bridgeConnected: false,
    }));
    expect(result.level).toBe('required');
    expect(result.reason).toContain('execution');
  });

  it('returns required when task requires command execution and bridge lacks system_tools', () => {
    const result = computeBridgeRecommendation(makeInput({
      taskRequiresCommandExecution: true,
      bridgeConnected: true,
      bridgeStatus: 'available',
      bridgeCapabilities: ['mcp_proxy'],
    }));
    expect(result.level).toBe('required');
    expect(result.reason).toContain('system_tools');
  });

  it('returns required when task requires local tool discovery and bridge not connected', () => {
    const result = computeBridgeRecommendation(makeInput({
      taskRequiresLocalToolDiscovery: true,
      bridgeConnected: false,
    }));
    expect(result.level).toBe('required');
    expect(result.reason).toContain('installed tools');
  });

  it('returns recommended when task requires OS detection and bridge not connected', () => {
    const result = computeBridgeRecommendation(makeInput({
      taskRequiresOsDetection: true,
      bridgeConnected: false,
    }));
    expect(result.level).toBe('recommended');
    expect(result.reason).toContain('fallback');
  });

  it('returns optional when task requires tool install and bridge has system_tools', () => {
    const result = computeBridgeRecommendation(makeInput({
      taskRequiresToolInstall: true,
      bridgeConnected: true,
      bridgeStatus: 'available',
      bridgeCapabilities: ['system_tools'],
    }));
    expect(result.level).toBe('optional');
  });
});
