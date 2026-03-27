import type { BridgeStatus, BridgeActivationState } from './contracts';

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
  not_installed: 'No bridge found on port 47832.',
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

// --- Activation state display ---

const ACTIVATION_LABELS: Record<BridgeActivationState, string> = {
  not_configured: 'Not Configured',
  connecting: 'Connecting...',
  connected: 'Connected',
  reconnecting: 'Reconnecting...',
  disconnected: 'Disconnected',
  manually_disconnected: 'Disconnected (Manual)',
};

const ACTIVATION_COLORS: Record<BridgeActivationState, string> = {
  not_configured: 'bg-gray-400',
  connecting: 'bg-yellow-500',
  connected: 'bg-green-500',
  reconnecting: 'bg-yellow-500',
  disconnected: 'bg-red-500',
  manually_disconnected: 'bg-gray-400',
};

const ACTIVATION_DESCRIPTIONS: Record<BridgeActivationState, string> = {
  not_configured: 'Bridge has not been configured yet.',
  connecting: 'Establishing connection to the bridge...',
  connected: 'Bridge is connected and active.',
  reconnecting: 'Attempting to reconnect to the bridge...',
  disconnected: 'Bridge connection was lost. Reconnecting automatically.',
  manually_disconnected: 'Bridge was disconnected manually. Use Connect to re-enable.',
};

export function activationStateLabel(state: BridgeActivationState): string {
  return ACTIVATION_LABELS[state];
}

export function activationStateColor(state: BridgeActivationState): string {
  return ACTIVATION_COLORS[state];
}

export function activationStateDescription(state: BridgeActivationState): string {
  return ACTIVATION_DESCRIPTIONS[state];
}
