import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { createStore } from 'zustand/vanilla';
import type { StoreApi } from 'zustand/vanilla';
import type { BridgeStoreState } from '@/stores/bridge-store';
import { BridgeStoreContext } from '@/stores/bridge-store-context';
import { CommandRunsPanel } from '@/components/bridge/command-runs-panel';
import { makeBridgeCommandRunSummary } from './bridge-test-helpers';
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
      <CommandRunsPanel />
    </BridgeStoreContext.Provider>,
  );
  return { ...result, store };
}

describe('CommandRunsPanel', () => {
  it('shows bridge-required message when bridge is not available', () => {
    renderPanel({ bridgeStatus: 'not_installed' });
    expect(screen.getByTestId('bridge-required-message')).toBeInTheDocument();
  });

  it('shows bridge-required message when system_tools capability is missing', () => {
    renderPanel({ bridgeStatus: 'available', capabilities: ['health'] });
    expect(screen.getByTestId('bridge-required-message')).toBeInTheDocument();
  });

  it('shows empty state when no command runs exist', async () => {
    const mockClient = {
      listCommandRuns: vi.fn().mockResolvedValue({ runs: [] }),
    } as unknown as BridgeHttpClient;

    renderPanel({
      bridgeStatus: 'available',
      capabilities: ['system_tools'],
      getHttpClient: vi.fn().mockReturnValue(mockClient),
    });

    await waitFor(() => {
      expect(screen.getByTestId('command-runs-empty')).toBeInTheDocument();
    });
  });

  it('renders command runs with status badges', async () => {
    const runs = [
      makeBridgeCommandRunSummary({ runId: 'run-001', kind: 'command', status: 'completed', summary: { command: 'git status', toolId: null } }),
      makeBridgeCommandRunSummary({ runId: 'run-002', kind: 'install', status: 'running', finishedAt: null, summary: { command: 'brew install ripgrep', toolId: 'ripgrep' } }),
      makeBridgeCommandRunSummary({ runId: 'run-003', kind: 'command', status: 'failed', summary: { command: 'npm test', toolId: null } }),
      makeBridgeCommandRunSummary({ runId: 'run-004', kind: 'command', status: 'terminated', summary: { command: 'long-process', toolId: null } }),
    ];
    const mockClient = {
      listCommandRuns: vi.fn().mockResolvedValue({ runs }),
    } as unknown as BridgeHttpClient;

    renderPanel({
      bridgeStatus: 'available',
      capabilities: ['system_tools'],
      getHttpClient: vi.fn().mockReturnValue(mockClient),
    });

    await waitFor(() => {
      expect(screen.getByTestId('command-run-run-001')).toBeInTheDocument();
    });

    const run1 = screen.getByTestId('command-run-run-001');
    expect(run1).toHaveTextContent('git status');
    expect(run1).toHaveTextContent('completed');
    expect(run1).toHaveTextContent('command');

    const run2 = screen.getByTestId('command-run-run-002');
    expect(run2).toHaveTextContent('brew install ripgrep');
    expect(run2).toHaveTextContent('running');
    expect(run2).toHaveTextContent('install');

    const run3 = screen.getByTestId('command-run-run-003');
    expect(run3).toHaveTextContent('failed');

    const run4 = screen.getByTestId('command-run-run-004');
    expect(run4).toHaveTextContent('terminated');
  });

  it('shows loading indicator while fetching runs', () => {
    const mockClient = {
      listCommandRuns: vi.fn().mockReturnValue(new Promise(() => {})),
    } as unknown as BridgeHttpClient;

    renderPanel({
      bridgeStatus: 'available',
      capabilities: ['system_tools'],
      getHttpClient: vi.fn().mockReturnValue(mockClient),
    });

    expect(screen.getByTestId('command-runs-loading')).toBeInTheDocument();
  });
});
