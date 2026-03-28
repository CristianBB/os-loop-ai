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
import { BRIDGE_EXPLANATION } from '@/lib/bridge/bridge-explanation';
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
      expect(screen.getByTestId('bridge-runtime-state-label')).toHaveTextContent('Not Configured');
      expect(screen.getByTestId('bridge-management-state')).toHaveTextContent('Not configured');
      expect(screen.getByTestId('bridge-auto-reconnect')).toHaveTextContent('Disabled');
      expect(screen.getByTestId('bridge-port')).toHaveTextContent('Not connected');
      expect(screen.getByTestId('bridge-configured-port')).toHaveTextContent('47832');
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
      expect(screen.getByTestId('bridge-runtime-state-label')).toHaveTextContent('Connected');
      expect(screen.getByTestId('bridge-port')).toHaveTextContent('47832');
      expect(screen.getByTestId('bridge-version')).toHaveTextContent('1.2.0');
      expect(screen.getByTestId('bridge-session-state')).toHaveTextContent('active');
    });

    it('renders the runtime port separately from the configured port', () => {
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
        },
        settingsOverrides: {
          settings: makeAgentSettings({
            bridgePort: 49001,
            bridgeConfiguredByUser: true,
            bridgeAutoReconnect: true,
          }),
        },
      });

      expect(screen.getByTestId('bridge-port')).toHaveTextContent('47832');
      expect(screen.getByTestId('bridge-configured-port')).toHaveTextContent('49001');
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
  });

  describe('capability cards', () => {
    it('renders all 8 capability cards with correct active/inactive states', () => {
      renderSection({
        bridgeOverrides: {
          capabilities: ['mcp_proxy', 'filesystem', 'health'],
        },
      });

      expect(screen.getByTestId('bridge-capability-mcp_proxy')).toHaveTextContent('Active');
      expect(screen.getByTestId('bridge-capability-filesystem')).toHaveTextContent('Active');
      expect(screen.getByTestId('bridge-capability-health')).toHaveTextContent('Active');
      expect(screen.getByTestId('bridge-capability-awake')).toHaveTextContent('Inactive');
      expect(screen.getByTestId('bridge-capability-system_info')).toHaveTextContent('Inactive');
      expect(screen.getByTestId('bridge-capability-system_tools')).toHaveTextContent('Inactive');
      expect(screen.getByTestId('bridge-capability-tool_install_recipes')).toHaveTextContent('Inactive');
      expect(screen.getByTestId('bridge-capability-version')).toHaveTextContent('Inactive');
    });

    it('shows system_info and system_tools as active when included in capabilities', () => {
      renderSection({
        bridgeOverrides: {
          capabilities: ['system_info', 'system_tools'],
        },
      });

      expect(screen.getByTestId('bridge-capability-system_info')).toHaveTextContent('Active');
      expect(screen.getByTestId('bridge-capability-system_tools')).toHaveTextContent('Active');
    });

    it('each capability card contains a description', () => {
      renderSection();
      const capCard = screen.getByTestId('bridge-capability-mcp_proxy');
      expect(capCard).toHaveTextContent('Proxies MCP server connections through the bridge');
    });
  });

  describe('system capabilities explanation', () => {
    it('renders system tool capabilities explanation', () => {
      renderSection();
      expect(screen.getByText(BRIDGE_EXPLANATION.systemToolCapabilities)).toBeInTheDocument();
    });

    it('renders authorization note', () => {
      renderSection();
      expect(screen.getByText(BRIDGE_EXPLANATION.authorizationNote)).toBeInTheDocument();
    });
  });

  describe('capability routing preferences', () => {
    it('renders 3 routing preference dropdowns with correct values', () => {
      renderSection();
      expect(screen.getByLabelText(/mcp routing/i)).toHaveValue('auto');
      expect(screen.getByLabelText(/awake routing/i)).toHaveValue('auto');
      expect(screen.getByLabelText(/filesystem routing/i)).toHaveValue('auto');
    });

    it('changing routing preference calls updateBridgeCapabilityPreferences', async () => {
      const user = userEvent.setup();
      const { settingsStore } = renderSection();
      const mcpSelect = screen.getByLabelText(/mcp routing/i);
      await user.selectOptions(mcpSelect, 'prefer_bridge');
      expect(settingsStore.getState().updateBridgeCapabilityPreferences).toHaveBeenCalledWith({
        mcp: 'prefer_bridge',
      });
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

    it('retry detection button calls scan', async () => {
      const user = userEvent.setup();
      const { bridgeStore } = renderSection();
      await user.click(screen.getByRole('button', { name: /retry detection/i }));
      expect(bridgeStore.getState().scan).toHaveBeenCalled();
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

    it('retry detection shows loading state', () => {
      renderSection({ bridgeOverrides: { loading: true } });
      expect(screen.getByRole('button', { name: /scanning/i })).toBeInTheDocument();
    });

    it('retry handshake button calls connect', async () => {
      const user = userEvent.setup();
      const { bridgeStore } = renderSection({
        bridgeOverrides: { port: 47832 },
      });
      await user.click(screen.getByRole('button', { name: /retry handshake/i }));
      expect(bridgeStore.getState().connect).toHaveBeenCalled();
    });

    it('retry handshake is disabled when no port', () => {
      renderSection({ bridgeOverrides: { port: null } });
      expect(screen.getByRole('button', { name: /retry handshake/i })).toBeDisabled();
    });
  });

  describe('discovery configuration', () => {
    it('displays the default configured port', () => {
      renderSection();
      expect(screen.getByTestId('bridge-configured-port')).toHaveTextContent('47832');
    });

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

  describe('recipe catalog section', () => {
    it('renders the Install Recipe Catalog heading', () => {
      renderSection();
      expect(screen.getByText('Install Recipe Catalog')).toBeInTheDocument();
    });

    it('shows bridge-required message when bridge is not available', () => {
      renderSection();
      expect(screen.getByTestId('recipe-bridge-required')).toBeInTheDocument();
    });
  });

  describe('bridge information', () => {
    it('renders bridge explanation content', () => {
      renderSection();
      expect(screen.getByText(BRIDGE_EXPLANATION.whatItIs)).toBeInTheDocument();
    });

    it('displays OS-specific download link', () => {
      renderSection();
      expect(
        screen.getByText('https://downloads.osloop.ai/bridge/latest/osloop-bridge-macos-universal.dmg'),
      ).toBeInTheDocument();
    });
  });
});
