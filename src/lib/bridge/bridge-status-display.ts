import type { BridgeStatus } from './contracts';

const LABELS: Record<BridgeStatus, string> = {
  unknown: 'Unknown',
  not_installed: 'Not Installed',
  not_running: 'Not Running',
  available: 'Connected',
  outdated: 'Outdated',
  handshake_failed: 'Handshake Failed',
  session_expired: 'Session Expired',
};

const COLORS: Record<BridgeStatus, string> = {
  unknown: 'bg-gray-400',
  not_installed: 'bg-gray-400',
  not_running: 'bg-yellow-500',
  available: 'bg-green-500',
  outdated: 'bg-orange-500',
  handshake_failed: 'bg-red-500',
  session_expired: 'bg-red-500',
};

const DESCRIPTIONS: Record<BridgeStatus, string> = {
  unknown: 'Bridge detection has not run yet.',
  not_installed: 'No bridge found on discovery ports 46321\u201346330.',
  not_running: 'Bridge is installed but not responding.',
  available: 'Bridge is connected and active.',
  outdated: 'Bridge protocol version mismatch. Please update.',
  handshake_failed: 'Session handshake failed. Retry or restart bridge.',
  session_expired: 'Session has expired. Reconnect to continue.',
};

export function bridgeStatusLabel(status: BridgeStatus): string {
  return LABELS[status];
}

export function bridgeStatusColor(status: BridgeStatus): string {
  return COLORS[status];
}

export function bridgeStatusDescription(status: BridgeStatus): string {
  return DESCRIPTIONS[status];
}
