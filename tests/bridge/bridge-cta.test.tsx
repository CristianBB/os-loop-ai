import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createStore } from 'zustand/vanilla';
import type { StoreApi } from 'zustand/vanilla';
import type { BridgeStoreState } from '@/stores/bridge-store';
import { BridgeStoreContext } from '@/stores/bridge-store-context';
import { BridgeCta } from '@/components/bridge/bridge-cta';
import type { BridgeRecommendation } from '@/lib/bridge/recommendation/bridge-recommendation';

function makeBridgeStore(overrides: Partial<BridgeStoreState> = {}): StoreApi<BridgeStoreState> {
  return createStore<BridgeStoreState>()(() => ({
    bridgeStatus: 'unknown',
    activationState: 'not_configured',
    loading: false,
    bridgeHealth: null,
    port: null,
    configuredPort: 47832,
    bridgeConfiguredByUser: false,
    autoReconnectEnabled: false,
    sessionState: 'idle',
    capabilities: [],
    error: null,
    downloadUrl: 'https://downloads.osloop.ai/bridge/latest/osloop-bridge-macos-universal.dmg',
    bridgeRuntime: {
      trayModeEnabled: false,
      listeningPort: null,
      defaultTimeoutMs: 300000,
      commandWhitelistCount: 0,
    },
    initialize: vi.fn(),
    scan: vi.fn(),
    connect: vi.fn(),
    disconnect: vi.fn(),
    activate: vi.fn(),
    manualDisconnect: vi.fn(),
    startReconnectLoop: vi.fn(),
    stopReconnectLoop: vi.fn(),
    launchBridge: vi.fn(),
    focusBridge: vi.fn(),
    openBridgeSettings: vi.fn(),
    getHttpClient: vi.fn().mockReturnValue(null),
    ...overrides,
  }));
}

interface RenderOptions {
  recommendation: BridgeRecommendation;
  onDismiss?: () => void;
  bridgeOverrides?: Partial<BridgeStoreState>;
}

function renderCta(options: RenderOptions) {
  const store = makeBridgeStore(options.bridgeOverrides);
  const result = render(
    <BridgeStoreContext.Provider value={store}>
      <BridgeCta
        recommendation={options.recommendation}
        onDismiss={options.onDismiss}
      />
    </BridgeStoreContext.Provider>,
  );
  return { ...result, store };
}

describe('BridgeCta', () => {
  it('returns null for optional recommendation', () => {
    const { container } = renderCta({
      recommendation: { level: 'optional', reason: 'Not needed.' },
    });
    expect(container.firstChild).toBeNull();
  });

  it('shows amber banner for recommended with reason and action buttons', () => {
    renderCta({
      recommendation: {
        level: 'recommended',
        reason: 'Bridge awake mode prevents device sleep during long-running tasks.',
      },
      onDismiss: vi.fn(),
    });
    expect(
      screen.getByText('Bridge awake mode prevents device sleep during long-running tasks.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /set up bridge/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /open bridge/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /dismiss/i })).toBeInTheDocument();
  });

  it('shows red banner for required with no dismiss button', () => {
    renderCta({
      recommendation: {
        level: 'required',
        reason: 'MCP server(s) GitHub are browser-incompatible and require the bridge.',
      },
    });
    expect(
      screen.getByText(/MCP server\(s\) GitHub are browser-incompatible/),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /dismiss/i })).not.toBeInTheDocument();
  });

  it('dismiss button calls onDismiss callback', async () => {
    const onDismiss = vi.fn();
    const user = userEvent.setup();
    renderCta({
      recommendation: {
        level: 'recommended',
        reason: 'Bridge is helpful.',
      },
      onDismiss,
    });
    await user.click(screen.getByRole('button', { name: /dismiss/i }));
    expect(onDismiss).toHaveBeenCalledOnce();
  });

  it('shows download button prominently when bridge is not installed', () => {
    renderCta({
      recommendation: { level: 'required', reason: 'Bridge required.' },
      bridgeOverrides: { bridgeStatus: 'not_installed' },
    });
    expect(screen.getByRole('button', { name: /download bridge/i })).toBeInTheDocument();
  });

  it('shows connected confirmation when bridge is available', () => {
    renderCta({
      recommendation: { level: 'recommended', reason: 'Bridge helpful.' },
      bridgeOverrides: { bridgeStatus: 'available' },
    });
    expect(screen.getByText(/bridge is connected/i)).toBeInTheDocument();
  });

  it('retry detection calls scan', async () => {
    const user = userEvent.setup();
    const { store } = renderCta({
      recommendation: { level: 'required', reason: 'Bridge required.' },
      bridgeOverrides: { bridgeStatus: 'not_installed' },
    });
    await user.click(screen.getByRole('button', { name: /retry detection/i }));
    expect(store.getState().scan).toHaveBeenCalled();
  });

  it('shows update message when bridge is outdated', () => {
    renderCta({
      recommendation: { level: 'recommended', reason: 'Bridge helpful.' },
      bridgeOverrides: { bridgeStatus: 'outdated' },
    });
    expect(screen.getByText(/update bridge/i)).toBeInTheDocument();
  });
});
