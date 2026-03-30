import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createStore } from 'zustand/vanilla';
import type { StoreApi } from 'zustand/vanilla';
import type { BridgeStoreState } from '@/stores/bridge-store';
import type { SettingsStoreState } from '@/stores/settings-store';
import type { CommandWhitelistStoreState } from '@/stores/command-whitelist-store';
import { BridgeStoreContext } from '@/stores/bridge-store-context';
import { SettingsStoreContext } from '@/stores/settings-store-context';
import { CommandWhitelistStoreContext } from '@/stores/command-whitelist-store-context';
import { BridgeSettingsSection } from '@/components/settings/bridge-settings-section';
import type { BridgeHealthResponse, BridgeCapabilityName } from '@/lib/bridge/contracts';
import { makeAgentSettings } from './settings-test-helpers';

const HEALTH_RESPONSE: BridgeHealthResponse = {
  protocolVersion: 'osloop.bridge.v1',
  bridgeVersion: '1.2.0',
  status: 'available',
  instanceId: 'inst-001',
  discoveryPort: 47832,
  capabilities: ['mcp_proxy', 'filesystem', 'awake', 'system_info', 'system_tools', 'tool_install_recipes', 'health', 'version'],
  os: { platform: 'macos', arch: 'arm64' },
};

const ALL_CAPABILITIES: readonly BridgeCapabilityName[] = [
  'mcp_proxy', 'filesystem', 'awake', 'system_info', 'system_tools', 'tool_install_recipes', 'command_permissions', 'tray_mode', 'health', 'version',
];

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

function makeSettingsStore(
  settingsOverrides: Partial<SettingsStoreState> = {},
): StoreApi<SettingsStoreState> {
  return createStore<SettingsStoreState>()(() => ({
    settings: makeAgentSettings(),
    loading: false,
    saving: false,
    error: null,
    validationErrors: [],
    providerKeyStatus: {},
    pendingProviderSwitch: null,
    loadSettings: vi.fn(),
    updateProvider: vi.fn(),
    completePendingProviderSwitch: vi.fn(),
    cancelPendingProviderSwitch: vi.fn(),
    updateModel: vi.fn(),
    updatePreferredLanguage: vi.fn(),
    updateCompactionThresholds: vi.fn(),
    updateMemoryRetrievalLimits: vi.fn(),
    updateSyncPreferences: vi.fn(),
    updateMarketplacePreferences: vi.fn(),
    updateWakeLockPreference: vi.fn(),
    updateBridgeCapabilityPreferences: vi.fn(),
    updateBridgePort: vi.fn(),
    updateBridgeConfiguredByUser: vi.fn(),
    updateBridgeAutoReconnect: vi.fn(),
    saveProviderApiKey: vi.fn(),
    removeProviderApiKey: vi.fn(),
    checkProviderApiKeys: vi.fn(),
    exportWorkspace: vi.fn(),
    importWorkspace: vi.fn(),
    ...settingsOverrides,
  }));
}

function makeCommandWhitelistStore(): StoreApi<CommandWhitelistStoreState> {
  return createStore<CommandWhitelistStoreState>()(() => ({
    entries: [],
    loading: false,
    error: null,
    loadEntries: vi.fn(),
    addCommand: vi.fn(),
    removeCommand: vi.fn(),
    isCommandWhitelisted: vi.fn().mockReturnValue(false),
    getWhitelistedCommandSet: vi.fn().mockReturnValue(new Set()),
  }));
}

interface RenderOptions {
  bridgeOverrides?: Partial<BridgeStoreState>;
  settingsOverrides?: Partial<SettingsStoreState>;
}

function renderSection(options: RenderOptions = {}) {
  const bridgeStore = makeBridgeStore(options.bridgeOverrides);
  const settingsStore = makeSettingsStore(options.settingsOverrides);
  const commandWhitelistStore = makeCommandWhitelistStore();

  const result = render(
    <BridgeStoreContext.Provider value={bridgeStore}>
      <SettingsStoreContext.Provider value={settingsStore}>
        <CommandWhitelistStoreContext.Provider value={commandWhitelistStore}>
          <BridgeSettingsSection />
        </CommandWhitelistStoreContext.Provider>
      </SettingsStoreContext.Provider>
    </BridgeStoreContext.Provider>,
  );

  return { ...result, bridgeStore, settingsStore };
}

describe('BridgeSettingsSection', () => {
  describe('status display', () => {
    it('renders unknown status for default state', () => {
      renderSection();
      expect(screen.getByTestId('bridge-status-label')).toHaveTextContent('Unknown');
      expect(screen.getByTestId('bridge-port')).toHaveTextContent('Not connected');
      expect(screen.getByTestId('bridge-version')).toHaveTextContent('N/A');
    });

    it('shows available status with port, version, and session state', () => {
      renderSection({
        bridgeOverrides: {
          bridgeStatus: 'available',
          activationState: 'connected',
          port: 47832,
          configuredPort: 47832,
          bridgeConfiguredByUser: true,
          autoReconnectEnabled: true,
          bridgeHealth: HEALTH_RESPONSE,
          sessionState: 'active',
          capabilities: ALL_CAPABILITIES,
        },
      });
      expect(screen.getByTestId('bridge-status-label')).toHaveTextContent('Connected');
      expect(screen.getByTestId('bridge-port')).toHaveTextContent('47832');
      expect(screen.getByTestId('bridge-version')).toHaveTextContent('1.2.0');
      expect(screen.getByTestId('bridge-session-state')).toHaveTextContent('active');
    });

    it('shows not_installed status', () => {
      renderSection({ bridgeOverrides: { bridgeStatus: 'not_installed' } });
      expect(screen.getByTestId('bridge-status-label')).toHaveTextContent('Not Installed');
    });

    it('shows handshake_failed status with error alert', () => {
      renderSection({
        bridgeOverrides: {
          bridgeStatus: 'handshake_failed',
          error: 'Connection refused',
        },
      });
      expect(screen.getByTestId('bridge-status-label')).toHaveTextContent('Handshake Failed');
      const alert = screen.getByRole('alert');
      expect(alert).toHaveTextContent('Connection refused');
    });

    it('shows outdated status', () => {
      renderSection({ bridgeOverrides: { bridgeStatus: 'outdated' } });
      expect(screen.getByTestId('bridge-status-label')).toHaveTextContent('Outdated');
    });

    it('shows session_expired status', () => {
      renderSection({ bridgeOverrides: { bridgeStatus: 'session_expired' } });
      expect(screen.getByTestId('bridge-status-label')).toHaveTextContent('Session Expired');
    });

    it('does not show error alert when no error', () => {
      renderSection();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('does not render second status grid row (runtime state, management, auto-reconnect, configured port)', () => {
      renderSection();
      expect(screen.queryByTestId('bridge-runtime-state-label')).not.toBeInTheDocument();
      expect(screen.queryByTestId('bridge-management-state')).not.toBeInTheDocument();
      expect(screen.queryByTestId('bridge-auto-reconnect')).not.toBeInTheDocument();
      expect(screen.queryByTestId('bridge-configured-port')).not.toBeInTheDocument();
    });
  });

  describe('capability badges', () => {
    it('renders capability badges with correct active/inactive states', () => {
      renderSection({
        bridgeOverrides: {
          capabilities: ['mcp_proxy', 'filesystem', 'health'],
        },
      });

      const mcpBadge = screen.getByTestId('bridge-capability-mcp_proxy');
      const fsBadge = screen.getByTestId('bridge-capability-filesystem');
      const awakeBadge = screen.getByTestId('bridge-capability-awake');

      expect(mcpBadge).toBeInTheDocument();
      expect(fsBadge).toBeInTheDocument();
      expect(awakeBadge).toBeInTheDocument();
    });

    it('does not render capability descriptions', () => {
      renderSection();
      expect(screen.queryByText('Proxies MCP server connections through the bridge')).not.toBeInTheDocument();
    });
  });

  describe('removed sections', () => {
    it('does not render System Tools panel', () => {
      renderSection();
      expect(screen.queryByText('Discovered System Tools')).not.toBeInTheDocument();
    });

    it('does not render Install Recipe Catalog', () => {
      renderSection();
      expect(screen.queryByText('Install Recipe Catalog')).not.toBeInTheDocument();
    });

    it('does not render Command Runs', () => {
      renderSection();
      expect(screen.queryByText('Command Runs')).not.toBeInTheDocument();
    });

    it('does not render routing preference dropdowns', () => {
      renderSection();
      expect(screen.queryByLabelText(/mcp routing/i)).not.toBeInTheDocument();
      expect(screen.queryByLabelText(/awake routing/i)).not.toBeInTheDocument();
      expect(screen.queryByLabelText(/filesystem routing/i)).not.toBeInTheDocument();
    });

    it('does not render About the Bridge section', () => {
      renderSection();
      expect(screen.queryByText('About the Bridge')).not.toBeInTheDocument();
    });

    it('does not render System Capabilities section', () => {
      renderSection();
      expect(screen.queryByText('System Capabilities')).not.toBeInTheDocument();
    });
  });

  describe('actions', () => {
    it('download button opens download URL', async () => {
      const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
      const user = userEvent.setup();
      renderSection();
      await user.click(screen.getByRole('button', { name: /download bridge/i }));
      expect(openSpy).toHaveBeenCalledWith(
        'https://downloads.osloop.ai/bridge/latest/osloop-bridge-macos-universal.dmg',
        '_blank',
      );
      openSpy.mockRestore();
    });

    it('download button is disabled when no URL', () => {
      renderSection({ bridgeOverrides: { downloadUrl: null } });
      expect(screen.getByRole('button', { name: /download bridge/i })).toBeDisabled();
    });

    it('open bridge button calls launchBridge', async () => {
      const user = userEvent.setup();
      const { bridgeStore } = renderSection();
      await user.click(screen.getByRole('button', { name: /open bridge$/i }));
      expect(bridgeStore.getState().launchBridge).toHaveBeenCalled();
    });

    it('connect bridge button calls activate', async () => {
      const user = userEvent.setup();
      const { bridgeStore } = renderSection();
      await user.click(screen.getByRole('button', { name: /^connect bridge$/i }));
      expect(bridgeStore.getState().activate).toHaveBeenCalled();
    });

    it('disconnect bridge button calls manualDisconnect', async () => {
      const user = userEvent.setup();
      const { bridgeStore } = renderSection({
        bridgeOverrides: {
          activationState: 'connected',
          bridgeConfiguredByUser: true,
          autoReconnectEnabled: true,
        },
      });
      await user.click(screen.getByRole('button', { name: /disconnect bridge/i }));
      expect(bridgeStore.getState().manualDisconnect).toHaveBeenCalled();
    });

    it('disconnect bridge is disabled when bridge was never configured', () => {
      renderSection();
      expect(screen.getByRole('button', { name: /disconnect bridge/i })).toBeDisabled();
    });

    it('renders exactly 4 action buttons', () => {
      renderSection();
      const section = screen.getByText('Actions').closest('section')!;
      const buttons = within(section).getAllByRole('button');
      expect(buttons).toHaveLength(4);
    });

    it('does not render Retry Detection button', () => {
      renderSection();
      expect(screen.queryByRole('button', { name: /retry detection/i })).not.toBeInTheDocument();
    });

    it('does not render Retry Handshake button', () => {
      renderSection();
      expect(screen.queryByRole('button', { name: /retry handshake/i })).not.toBeInTheDocument();
    });

    it('does not render Focus Bridge button', () => {
      renderSection();
      expect(screen.queryByRole('button', { name: /focus bridge/i })).not.toBeInTheDocument();
    });

    it('does not render Open Bridge Settings button', () => {
      renderSection();
      expect(screen.queryByRole('button', { name: /open bridge settings/i })).not.toBeInTheDocument();
    });
  });

  describe('discovery configuration', () => {
    it('port input is rendered', () => {
      renderSection();
      expect(screen.getByTestId('bridge-port-input')).toBeInTheDocument();
    });

    it('persists a valid configured port edit', async () => {
      const user = userEvent.setup();
      const { settingsStore } = renderSection();

      await user.clear(screen.getByTestId('bridge-port-input'));
      await user.type(screen.getByTestId('bridge-port-input'), '49001');
      await user.click(screen.getByRole('button', { name: /save bridge port/i }));

      expect(settingsStore.getState().updateBridgePort).toHaveBeenCalledWith(49001);
      expect(screen.queryByText('Bridge port must be between 1024 and 65535.')).not.toBeInTheDocument();
    });

    it('shows validation when the configured port is outside the allowed range', async () => {
      const user = userEvent.setup();
      const { settingsStore } = renderSection();

      await user.clear(screen.getByTestId('bridge-port-input'));
      await user.type(screen.getByTestId('bridge-port-input'), '80');
      await user.click(screen.getByRole('button', { name: /save bridge port/i }));

      expect(settingsStore.getState().updateBridgePort).not.toHaveBeenCalled();
      expect(screen.getByText('Bridge port must be between 1024 and 65535.')).toBeInTheDocument();
    });
  });
});
