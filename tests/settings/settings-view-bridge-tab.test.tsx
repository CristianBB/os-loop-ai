import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createStore } from 'zustand/vanilla';
import type { StoreApi } from 'zustand/vanilla';
import type { SettingsStoreState } from '@/stores/settings-store';
import type { BridgeStoreState } from '@/stores/bridge-store';
import type { McpStoreState } from '@/stores/mcp-store';
import type { LocalMcpServerStoreState } from '@/stores/local-mcp-server-store';
import type { FilesystemStoreState } from '@/stores/filesystem-store';
import type { WakeLockStoreState } from '@/stores/wake-lock-store';
import type { SchedulerStoreState } from '@/stores/scheduler-store';
import { SettingsStoreContext } from '@/stores/settings-store-context';
import { BridgeStoreContext } from '@/stores/bridge-store-context';
import { McpStoreContext } from '@/stores/mcp-store-context';
import { LocalMcpServerStoreContext } from '@/stores/local-mcp-server-store-context';
import { FilesystemStoreContext } from '@/stores/filesystem-store-context';
import { WakeLockStoreContext } from '@/stores/wake-lock-store-context';
import { SchedulerStoreContext } from '@/stores/scheduler-store-context';
import { CommandWhitelistStoreContext } from '@/stores/command-whitelist-store-context';
import type { CommandWhitelistStoreState } from '@/stores/command-whitelist-store';
import { SettingsView } from '@/components/settings/settings-view';
import { createSettingsStore } from '@/stores/settings-store';
import type { SecretRecord, CredentialBinding, UUIDv7 } from '@/types';
import type { SecretRecordRepository, CredentialBindingRepository } from '@/lib/db/repositories/interfaces';
import { StubAgentDocumentRepository, makeIdGen, makeTsGen } from './settings-test-helpers';

class StubSecretRecordRepository implements SecretRecordRepository {
  private store = new Map<string, SecretRecord>();
  async get(id: string) { return this.store.get(id); }
  async getAll() { return [...this.store.values()]; }
  async put(entity: SecretRecord) { this.store.set(entity.id, entity); return entity.id; }
  async bulkPut(entities: SecretRecord[]) { return Promise.all(entities.map((e) => this.put(e))); }
  async delete(id: string) { this.store.delete(id); }
  async count() { return this.store.size; }
  async clear() { this.store.clear(); }
  async getByName(name: string) { return [...this.store.values()].find((s) => s.name === name); }
}

class StubCredentialBindingRepository implements CredentialBindingRepository {
  private store = new Map<string, CredentialBinding>();
  async get(id: string) { return this.store.get(id); }
  async getAll() { return [...this.store.values()]; }
  async put(entity: CredentialBinding) { this.store.set(entity.id, entity); return entity.id; }
  async bulkPut(entities: CredentialBinding[]) { return Promise.all(entities.map((e) => this.put(e))); }
  async delete(id: string) { this.store.delete(id); }
  async count() { return this.store.size; }
  async clear() { this.store.clear(); }
  async getBySecretId(id: UUIDv7) { return [...this.store.values()].filter((b) => b.secretId === id); }
  async getByTarget(targetType: string, targetId: string) {
    return [...this.store.values()].filter((b) => b.targetType === targetType && b.targetId === targetId);
  }
  async getActive() { return [...this.store.values()].filter((b) => b.revokedAt === null); }
}

function makeBridgeStore(): StoreApi<BridgeStoreState> {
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
  }));
}

function makeMcpStore(): StoreApi<McpStoreState> {
  return createStore<McpStoreState>()(() => ({
    servers: [],
    connectionStatuses: {},
    serverCapabilities: {},
    loading: false,
    error: null,
    pendingServerProposal: null,
    loadServers: vi.fn(),
    addServer: vi.fn(),
    removeServer: vi.fn(),
    updateServer: vi.fn(),
    connectServer: vi.fn(),
    disconnectServer: vi.fn(),
    refreshStatuses: vi.fn(),
    acceptProposal: vi.fn(),
    dismissProposal: vi.fn(),
    inspectServer: vi.fn().mockReturnValue(null),
  }));
}

function makeLocalMcpStore(): StoreApi<LocalMcpServerStoreState> {
  return createStore<LocalMcpServerStoreState>()(() => ({
    running: false,
    exposedTools: [],
    exposedResources: [],
    recentRequests: [],
    loading: false,
    error: null,
    start: vi.fn(),
    stop: vi.fn(),
    loadExposure: vi.fn(),
    updateExposure: vi.fn(),
  }));
}

function makeFilesystemStore(): StoreApi<FilesystemStoreState> {
  return createStore<FilesystemStoreState>()(() => ({
    handles: [],
    handlePermissionStatuses: {},
    loading: false,
    error: null,
    loadHandles: vi.fn(),
    revokeHandle: vi.fn(),
    revalidateHandle: vi.fn(),
  }));
}

function makeWakeLockStore(): StoreApi<WakeLockStoreState> {
  return createStore<WakeLockStoreState>()(() => ({
    active: false,
    activeRunId: null,
    preference: 'ask_every_time',
    loading: false,
    loadState: vi.fn(),
    updatePreference: vi.fn(),
  }));
}

function makeSchedulerStore(): StoreApi<SchedulerStoreState> {
  return createStore<SchedulerStoreState>()(() => ({
    tasks: [],
    selectedTaskId: null,
    runsForSelectedTask: [],
    loading: false,
    error: null,
    reconcilerCleanup: null,
    loadTasks: vi.fn(),
    loadRunsForTask: vi.fn(),
    createTask: vi.fn(),
    updateTask: vi.fn(),
    deleteTask: vi.fn(),
    toggleEnabled: vi.fn(),
    selectTask: vi.fn(),
    startReconciler: vi.fn(),
    stopReconciler: vi.fn(),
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

describe('SettingsView — Bridge tab', () => {
  let settingsStore: StoreApi<SettingsStoreState>;

  beforeEach(async () => {
    settingsStore = createSettingsStore({
      agentDocumentRepo: new StubAgentDocumentRepository(),
      secretRepo: new StubSecretRecordRepository(),
      bindingRepo: new StubCredentialBindingRepository(),
      db: null,
      idGen: makeIdGen(),
      tsGen: makeTsGen(),
    });
    await settingsStore.getState().loadSettings();
  });

  function renderView() {
    return render(
      <SettingsStoreContext.Provider value={settingsStore}>
        <BridgeStoreContext.Provider value={makeBridgeStore()}>
          <McpStoreContext.Provider value={makeMcpStore()}>
            <LocalMcpServerStoreContext.Provider value={makeLocalMcpStore()}>
              <FilesystemStoreContext.Provider value={makeFilesystemStore()}>
                <WakeLockStoreContext.Provider value={makeWakeLockStore()}>
                  <SchedulerStoreContext.Provider value={makeSchedulerStore()}>
                    <CommandWhitelistStoreContext.Provider value={makeCommandWhitelistStore()}>
                      <SettingsView />
                    </CommandWhitelistStoreContext.Provider>
                  </SchedulerStoreContext.Provider>
                </WakeLockStoreContext.Provider>
              </FilesystemStoreContext.Provider>
            </LocalMcpServerStoreContext.Provider>
          </McpStoreContext.Provider>
        </BridgeStoreContext.Provider>
      </SettingsStoreContext.Provider>,
    );
  }

  it('has a Bridge tab in the tab list', () => {
    renderView();
    expect(screen.getByRole('tab', { name: /bridge/i })).toBeInTheDocument();
  });

  it('clicking Bridge tab renders bridge settings content', async () => {
    const user = userEvent.setup();
    renderView();
    await user.click(screen.getByRole('tab', { name: /bridge/i }));
    expect(screen.getByText('Bridge Status')).toBeInTheDocument();
    expect(screen.getByText('Bridge Capabilities')).toBeInTheDocument();
    expect(screen.getByText('Actions')).toBeInTheDocument();
  });
});
