import { describe, it, expect } from 'vitest';
import type { BridgeStatus, BridgeActivationState } from '@/lib/bridge/contracts';
import {
  bridgeStatusLabel,
  bridgeStatusColor,
  bridgeStatusDescription,
  activationStateLabel,
  activationStateColor,
  activationStateDescription,
} from '@/lib/bridge/bridge-status-display';

describe('bridgeStatusLabel', () => {
  it.each<[BridgeStatus, string]>([
    ['unknown', 'Unknown'],
    ['not_installed', 'Not Installed'],
    ['not_running', 'Not Running'],
    ['available', 'Connected'],
    ['outdated', 'Outdated'],
    ['handshake_failed', 'Handshake Failed'],
    ['session_expired', 'Session Expired'],
  ])('returns "%s" → "%s"', (status, expected) => {
    expect(bridgeStatusLabel(status)).toBe(expected);
  });
});

describe('bridgeStatusColor', () => {
  it.each<[BridgeStatus, string]>([
    ['unknown', 'bg-gray-400'],
    ['not_installed', 'bg-gray-400'],
    ['not_running', 'bg-yellow-500'],
    ['available', 'bg-green-500'],
    ['outdated', 'bg-orange-500'],
    ['handshake_failed', 'bg-red-500'],
    ['session_expired', 'bg-red-500'],
  ])('returns "%s" → "%s"', (status, expected) => {
    expect(bridgeStatusColor(status)).toBe(expected);
  });
});

describe('bridgeStatusDescription', () => {
  it.each<[BridgeStatus, string]>([
    ['unknown', 'Bridge detection has not run yet.'],
    ['not_installed', 'No bridge found on port 47832.'],
    ['not_running', 'Bridge is installed but not responding.'],
    ['available', 'Bridge is connected and active.'],
    ['outdated', 'Bridge protocol version mismatch. Please update.'],
    ['handshake_failed', 'Session handshake failed. Retry or restart bridge.'],
    ['session_expired', 'Session has expired. Reconnect to continue.'],
  ])('returns "%s" → "%s"', (status, expected) => {
    expect(bridgeStatusDescription(status)).toBe(expected);
  });
});

describe('activationStateLabel', () => {
  it.each<[BridgeActivationState, string]>([
    ['not_configured', 'Not Configured'],
    ['connecting', 'Connecting...'],
    ['connected', 'Connected'],
    ['reconnecting', 'Reconnecting...'],
    ['disconnected', 'Disconnected'],
    ['manually_disconnected', 'Disconnected (Manual)'],
  ])('returns "%s" → "%s"', (state, expected) => {
    expect(activationStateLabel(state)).toBe(expected);
  });
});

describe('activationStateColor', () => {
  it.each<[BridgeActivationState, string]>([
    ['not_configured', 'bg-gray-400'],
    ['connecting', 'bg-yellow-500'],
    ['connected', 'bg-green-500'],
    ['reconnecting', 'bg-yellow-500'],
    ['disconnected', 'bg-red-500'],
    ['manually_disconnected', 'bg-gray-400'],
  ])('returns "%s" → "%s"', (state, expected) => {
    expect(activationStateColor(state)).toBe(expected);
  });
});

describe('activationStateDescription', () => {
  it.each<[BridgeActivationState, string]>([
    ['not_configured', 'Bridge has not been configured yet.'],
    ['connecting', 'Establishing connection to the bridge...'],
    ['connected', 'Bridge is connected and active.'],
    ['reconnecting', 'Attempting to reconnect to the bridge...'],
    ['disconnected', 'Bridge connection was lost. Reconnecting automatically.'],
    ['manually_disconnected', 'Bridge was disconnected manually. Use Connect to re-enable.'],
  ])('returns "%s" → "%s"', (state, expected) => {
    expect(activationStateDescription(state)).toBe(expected);
  });
});
