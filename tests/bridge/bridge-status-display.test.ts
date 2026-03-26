import { describe, it, expect } from 'vitest';
import type { BridgeStatus } from '@/lib/bridge/contracts';
import {
  bridgeStatusLabel,
  bridgeStatusColor,
  bridgeStatusDescription,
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
    ['not_installed', 'No bridge found on discovery ports 46321\u201346330.'],
    ['not_running', 'Bridge is installed but not responding.'],
    ['available', 'Bridge is connected and active.'],
    ['outdated', 'Bridge protocol version mismatch. Please update.'],
    ['handshake_failed', 'Session handshake failed. Retry or restart bridge.'],
    ['session_expired', 'Session has expired. Reconnect to continue.'],
  ])('returns "%s" → "%s"', (status, expected) => {
    expect(bridgeStatusDescription(status)).toBe(expected);
  });
});
