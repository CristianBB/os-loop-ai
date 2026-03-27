import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { createStore } from 'zustand/vanilla';
import type { McpStoreState } from '@/stores/mcp-store';
import type { LocalMcpServerStoreState } from '@/stores/local-mcp-server-store';
import type { FilesystemStoreState } from '@/stores/filesystem-store';
import type { WakeLockStoreState } from '@/stores/wake-lock-store';
import type { SchedulerStoreState } from '@/stores/scheduler-store';
import { McpStoreContext } from '@/stores/mcp-store-context';
import { LocalMcpServerStoreContext } from '@/stores/local-mcp-server-store-context';
import { FilesystemStoreContext } from '@/stores/filesystem-store-context';
import { WakeLockStoreContext } from '@/stores/wake-lock-store-context';
import { SchedulerStoreContext } from '@/stores/scheduler-store-context';
import { CapabilityOverviewSection } from '@/components/settings/capability-overview-section';
import type { McpServerConfig, IsoDateString, UUIDv7, ScheduledTask } from '@/types';

function makeMcpStore(overrides: Partial<McpStoreState> = {}) {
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
    ...overrides,
  }));
}

function makeLocalMcpStore(overrides: Partial<LocalMcpServerStoreState> = {}) {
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
    ...overrides,
  }));
}

function makeFilesystemStore(overrides: Partial<FilesystemStoreState> = {}) {
  return createStore<FilesystemStoreState>()(() => ({
    handles: [],
    handlePermissionStatuses: {},
    loading: false,
    error: null,
    loadHandles: vi.fn(),
    revokeHandle: vi.fn(),
    revalidateHandle: vi.fn(),
    ...overrides,
  }));
}

function makeWakeLockStore(overrides: Partial<WakeLockStoreState> = {}) {
  return createStore<WakeLockStoreState>()(() => ({
    active: false,
    activeRunId: null,
    preference: 'ask_every_time',
    loading: false,
    loadState: vi.fn(),
    updatePreference: vi.fn(),
    ...overrides,
  }));
}

function makeSchedulerStore(overrides: Partial<SchedulerStoreState> = {}) {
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
    ...overrides,
  }));
}

interface RenderOptions {
  mcpOverrides?: Partial<McpStoreState>;
  localMcpOverrides?: Partial<LocalMcpServerStoreState>;
  filesystemOverrides?: Partial<FilesystemStoreState>;
  wakeLockOverrides?: Partial<WakeLockStoreState>;
  schedulerOverrides?: Partial<SchedulerStoreState>;
}

function renderWithStores(options: RenderOptions = {}) {
  const mcpStore = makeMcpStore(options.mcpOverrides);
  const localMcpStore = makeLocalMcpStore(options.localMcpOverrides);
  const filesystemStore = makeFilesystemStore(options.filesystemOverrides);
  const wakeLockStore = makeWakeLockStore(options.wakeLockOverrides);
  const schedulerStore = makeSchedulerStore(options.schedulerOverrides);

  return render(
    <McpStoreContext.Provider value={mcpStore}>
      <LocalMcpServerStoreContext.Provider value={localMcpStore}>
        <FilesystemStoreContext.Provider value={filesystemStore}>
          <WakeLockStoreContext.Provider value={wakeLockStore}>
            <SchedulerStoreContext.Provider value={schedulerStore}>
              <CapabilityOverviewSection />
            </SchedulerStoreContext.Provider>
          </WakeLockStoreContext.Provider>
        </FilesystemStoreContext.Provider>
      </LocalMcpServerStoreContext.Provider>
    </McpStoreContext.Provider>,
  );
}

const SERVER_A: McpServerConfig = {
  id: '01942e8f-0001-7000-8000-000000000001' as UUIDv7,
  name: 'GitHub MCP',
  url: 'http://localhost:3100/mcp',
  transportType: 'streamable-http',
  enabled: true,
  headers: {},
  credentialBindingIds: [],
  reconnectPolicy: { maxRetries: 5, baseDelayMs: 1000, maxDelayMs: 30000 },
  createdAt: '2025-02-01T00:00:00.000Z' as IsoDateString,
  updatedAt: '2025-02-01T00:00:00.000Z' as IsoDateString,
};

const TASK_A: ScheduledTask = {
  id: '01942e8f-0001-7000-8000-000000000020' as UUIDv7,
  name: 'Daily backup',
  description: '',
  schedule: { type: 'cron', intervalMs: null, cronExpression: '0 0 * * *', scheduledAt: null },
  enabled: true,
  lastRunId: null,
  nextRunAt: '2025-03-02T00:00:00.000Z' as IsoDateString,
  missedRunPolicy: 'skip',
  retryPolicy: null,
  executionMode: 'local',
  systemToolScope: null,
  createdAt: '2025-02-01T00:00:00.000Z' as IsoDateString,
  updatedAt: '2025-02-01T00:00:00.000Z' as IsoDateString,
};

describe('CapabilityOverviewSection', () => {
  it('renders capability sections', () => {
    renderWithStores();

    expect(screen.getByText('Connected MCP Servers')).toBeInTheDocument();
    expect(screen.getByText('Local MCP Server')).toBeInTheDocument();
    expect(screen.getByText('Wake Lock')).toBeInTheDocument();
    expect(screen.getByText('Filesystem Handles')).toBeInTheDocument();
    expect(screen.getByText('Scheduled Tasks')).toBeInTheDocument();
    expect(screen.getByText('Registered Tools')).toBeInTheDocument();
  });

  it('shows correct counts', () => {
    renderWithStores({
      mcpOverrides: {
        servers: [SERVER_A],
        connectionStatuses: { [SERVER_A.id]: 'connected' },
        serverCapabilities: {
          [SERVER_A.id]: {
            tools: [{ name: 'search', description: 'Search repos', inputSchema: {} }],
            resources: [],
            prompts: [],
          },
        },
      },
      localMcpOverrides: { running: true },
      filesystemOverrides: {
        handles: [
          {
            id: '01942e8f-0001-7000-8000-000000000010' as UUIDv7,
            kind: 'file',
            name: 'data.json',
            handle: null as unknown as FileSystemFileHandle,
            grantedToSkillIds: [],
            createdAt: '2025-02-01T00:00:00.000Z' as IsoDateString,
          },
        ],
      },
      wakeLockOverrides: { active: true },
      schedulerOverrides: { tasks: [TASK_A] },
    });

    // Connected MCP Servers: 1 / 1
    expect(screen.getByText('1 / 1')).toBeInTheDocument();
    // Registered Tools: 1, Filesystem Handles: 1, Scheduled Tasks: 1
    expect(screen.getAllByText('1')).toHaveLength(3);
    // Local MCP Server: Running
    expect(screen.getByText('Running')).toBeInTheDocument();
    // Wake Lock: Active
    expect(screen.getByText('Active')).toBeInTheDocument();
    // Detail text confirms counts
    expect(screen.getByText('From 1 connected server')).toBeInTheDocument();
    expect(screen.getByText('1 handle registered')).toBeInTheDocument();
    expect(screen.getByText('1 enabled, 0 disabled')).toBeInTheDocument();
  });
});
