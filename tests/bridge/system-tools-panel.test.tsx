import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { createStore } from 'zustand/vanilla';
import type { StoreApi } from 'zustand/vanilla';
import type { BridgeStoreState } from '@/stores/bridge-store';
import { BridgeStoreContext } from '@/stores/bridge-store-context';
import { SystemToolsPanel } from '@/components/bridge/system-tools-panel';
import { makeBridgeSystemToolEntry } from './bridge-test-helpers';
import type { BridgeHttpClient } from '@/lib/bridge/client/bridge-http-client';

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
    downloadUrl: null,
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

function renderPanel(overrides: Partial<BridgeStoreState> = {}) {
  const store = makeBridgeStore(overrides);
  const result = render(
    <BridgeStoreContext.Provider value={store}>
      <SystemToolsPanel />
    </BridgeStoreContext.Provider>,
  );
  return { ...result, store };
}

describe('SystemToolsPanel', () => {
  it('shows bridge-required message when bridge is not available', () => {
    renderPanel({ bridgeStatus: 'not_installed' });
    expect(screen.getByTestId('bridge-required-message')).toBeInTheDocument();
  });

  it('shows bridge-required message when system_tools capability is missing', () => {
    renderPanel({ bridgeStatus: 'available', capabilities: ['health'] });
    expect(screen.getByTestId('bridge-required-message')).toBeInTheDocument();
  });

  it('shows empty state when bridge is available but no tools exist', async () => {
    const mockClient = {
      listSystemTools: vi.fn().mockResolvedValue({ tools: [] }),
    } as unknown as BridgeHttpClient;

    renderPanel({
      bridgeStatus: 'available',
      capabilities: ['system_tools'],
      getHttpClient: vi.fn().mockReturnValue(mockClient),
    });

    await waitFor(() => {
      expect(screen.getByTestId('system-tools-empty')).toBeInTheDocument();
    });
  });

  it('renders tool cards when bridge returns tools', async () => {
    const tools = [
      makeBridgeSystemToolEntry({ id: 'git', displayName: 'Git', status: 'installed', version: '2.43.0' }),
      makeBridgeSystemToolEntry({ id: 'node', displayName: 'Node.js', status: 'not_installed', version: null }),
      makeBridgeSystemToolEntry({ id: 'docker', displayName: 'Docker', status: 'unknown', version: null }),
    ];
    const mockClient = {
      listSystemTools: vi.fn().mockResolvedValue({ tools }),
    } as unknown as BridgeHttpClient;

    renderPanel({
      bridgeStatus: 'available',
      capabilities: ['system_tools'],
      getHttpClient: vi.fn().mockReturnValue(mockClient),
    });

    await waitFor(() => {
      expect(screen.getByTestId('system-tool-git')).toBeInTheDocument();
    });

    expect(screen.getByTestId('system-tool-git')).toHaveTextContent('Git');
    expect(screen.getByTestId('system-tool-git')).toHaveTextContent('installed');
    expect(screen.getByTestId('system-tool-git')).toHaveTextContent('2.43.0');

    expect(screen.getByTestId('system-tool-node')).toHaveTextContent('Node.js');
    expect(screen.getByTestId('system-tool-node')).toHaveTextContent('not_installed');

    expect(screen.getByTestId('system-tool-docker')).toHaveTextContent('Docker');
    expect(screen.getByTestId('system-tool-docker')).toHaveTextContent('unknown');
  });

  it('shows loading indicator while fetching tools', () => {
    const mockClient = {
      listSystemTools: vi.fn().mockReturnValue(new Promise(() => {})),
    } as unknown as BridgeHttpClient;

    renderPanel({
      bridgeStatus: 'available',
      capabilities: ['system_tools'],
      getHttpClient: vi.fn().mockReturnValue(mockClient),
    });

    expect(screen.getByTestId('system-tools-loading')).toBeInTheDocument();
  });
});
