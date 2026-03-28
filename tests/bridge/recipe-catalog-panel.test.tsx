import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { createStore } from 'zustand/vanilla';
import type { StoreApi } from 'zustand/vanilla';
import type { BridgeStoreState } from '@/stores/bridge-store';
import { BridgeStoreContext } from '@/stores/bridge-store-context';
import { RecipeCatalogPanel } from '@/components/bridge/recipe-catalog-panel';
import { makeBridgeToolRecipe } from './bridge-test-helpers';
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
      <RecipeCatalogPanel />
    </BridgeStoreContext.Provider>,
  );
  return { ...result, store };
}

describe('RecipeCatalogPanel', () => {
  it('shows bridge-required message when bridge is not available', () => {
    renderPanel({ bridgeStatus: 'not_installed' });
    expect(screen.getByTestId('recipe-bridge-required')).toBeInTheDocument();
  });

  it('shows bridge-required message when tool_install_recipes capability is missing', () => {
    renderPanel({ bridgeStatus: 'available', capabilities: ['system_tools', 'health'] });
    expect(screen.getByTestId('recipe-bridge-required')).toBeInTheDocument();
  });

  it('shows empty state when bridge returns empty recipe list', async () => {
    const mockClient = {
      listToolRecipes: vi.fn().mockResolvedValue({ recipes: [] }),
    } as unknown as BridgeHttpClient;

    renderPanel({
      bridgeStatus: 'available',
      capabilities: ['tool_install_recipes'],
      getHttpClient: vi.fn().mockReturnValue(mockClient),
    });

    await waitFor(() => {
      expect(screen.getByTestId('recipe-catalog-empty')).toBeInTheDocument();
    });
  });

  it('renders recipe cards with correct content', async () => {
    const recipes = [
      makeBridgeToolRecipe({
        toolId: 'ripgrep',
        displayName: 'ripgrep',
        supportedPlatforms: ['macos', 'linux'],
        supportedArchitectures: ['arm64', 'x86_64'],
        installMethods: [
          { kind: 'package_manager', packageManager: 'brew', commandTemplate: 'brew install ripgrep', versionStrategy: 'latest' },
          { kind: 'package_manager', packageManager: 'apt', commandTemplate: 'apt-get install -y ripgrep', versionStrategy: 'latest' },
        ],
      }),
      makeBridgeToolRecipe({
        toolId: 'node',
        displayName: 'Node.js',
        supportedPlatforms: ['macos', 'linux', 'windows'],
        supportedArchitectures: ['arm64', 'x86_64'],
        installMethods: [
          { kind: 'package_manager', packageManager: 'brew', commandTemplate: 'brew install node', versionStrategy: 'latest' },
        ],
      }),
    ];

    const mockClient = {
      listToolRecipes: vi.fn().mockResolvedValue({ recipes }),
    } as unknown as BridgeHttpClient;

    renderPanel({
      bridgeStatus: 'available',
      capabilities: ['tool_install_recipes'],
      getHttpClient: vi.fn().mockReturnValue(mockClient),
    });

    await waitFor(() => {
      expect(screen.getByTestId('recipe-card-ripgrep')).toBeInTheDocument();
    });

    const ripgrepCard = screen.getByTestId('recipe-card-ripgrep');
    expect(ripgrepCard).toHaveTextContent('ripgrep');
    expect(ripgrepCard).toHaveTextContent('macos');
    expect(ripgrepCard).toHaveTextContent('linux');
    expect(ripgrepCard).toHaveTextContent('arm64');
    expect(ripgrepCard).toHaveTextContent('x86_64');
    expect(ripgrepCard).toHaveTextContent('2 install methods');

    const nodeCard = screen.getByTestId('recipe-card-node');
    expect(nodeCard).toHaveTextContent('Node.js');
    expect(nodeCard).toHaveTextContent('windows');
    expect(nodeCard).toHaveTextContent('1 install method');
  });

  it('shows loading indicator while fetching recipes', () => {
    const mockClient = {
      listToolRecipes: vi.fn().mockReturnValue(new Promise(() => {})),
    } as unknown as BridgeHttpClient;

    renderPanel({
      bridgeStatus: 'available',
      capabilities: ['tool_install_recipes'],
      getHttpClient: vi.fn().mockReturnValue(mockClient),
    });

    expect(screen.getByTestId('recipe-catalog-loading')).toBeInTheDocument();
  });
});
