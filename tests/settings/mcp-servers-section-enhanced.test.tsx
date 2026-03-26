import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { createStore } from 'zustand/vanilla';
import type { McpStoreState } from '@/stores/mcp-store';
import type { VaultStoreState } from '@/stores/vault-store';
import { McpStoreContext } from '@/stores/mcp-store-context';
import { VaultStoreContext } from '@/stores/vault-store-context';
import { McpServersSection } from '@/components/settings/mcp-servers-section';
import type { McpServerConfig, IsoDateString, UUIDv7 } from '@/types';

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

const SERVER_B: McpServerConfig = {
  id: '01942e8f-0001-7000-8000-000000000002' as UUIDv7,
  name: 'Slack MCP',
  url: 'http://localhost:3200/mcp',
  transportType: 'sse',
  enabled: true,
  headers: {},
  credentialBindingIds: [],
  reconnectPolicy: { maxRetries: 5, baseDelayMs: 1000, maxDelayMs: 30000 },
  createdAt: '2025-02-01T00:00:00.000Z' as IsoDateString,
  updatedAt: '2025-02-01T00:00:00.000Z' as IsoDateString,
};

const emptyVaultStore = createStore<VaultStoreState>()(() => ({
  secrets: [],
  bindings: [],
  loading: false,
  error: null,
  loadSecrets: vi.fn(),
  loadBindings: vi.fn(),
  addSecret: vi.fn(),
  updateSecret: vi.fn(),
  decryptSecret: vi.fn(),
  deleteSecret: vi.fn(),
  createBinding: vi.fn(),
  revokeBinding: vi.fn(),
  getBindingsForSecret: vi.fn().mockResolvedValue([]),
}));

function renderWithStore(store: ReturnType<typeof makeMcpStore>) {
  return render(
    <McpStoreContext.Provider value={store}>
      <VaultStoreContext.Provider value={emptyVaultStore}>
        <McpServersSection />
      </VaultStoreContext.Provider>
    </McpStoreContext.Provider>,
  );
}

describe('McpServersSection (enhanced)', () => {
  it('renders agent proposal banner when pendingServerProposal exists', () => {
    const store = makeMcpStore({
      pendingServerProposal: {
        name: 'Proposed Server',
        url: 'http://example.com/mcp',
        transportType: 'streamable-http',
        enabled: true,
        headers: {},
        credentialBindingIds: [],
        reconnectPolicy: { maxRetries: 5, baseDelayMs: 1000, maxDelayMs: 30000 },
      },
    });

    renderWithStore(store);

    expect(screen.getByText('Agent Server Proposal')).toBeInTheDocument();
    expect(screen.getByText('Proposed Server')).toBeInTheDocument();
    expect(screen.getByText('http://example.com/mcp')).toBeInTheDocument();
  });

  it('accept proposal calls acceptProposal', () => {
    const acceptProposal = vi.fn();
    const store = makeMcpStore({
      pendingServerProposal: {
        name: 'Proposed Server',
        url: 'http://example.com/mcp',
        transportType: 'streamable-http',
        enabled: true,
        headers: {},
        credentialBindingIds: [],
        reconnectPolicy: { maxRetries: 5, baseDelayMs: 1000, maxDelayMs: 30000 },
      },
      acceptProposal,
    });

    renderWithStore(store);
    fireEvent.click(screen.getByRole('button', { name: /accept/i }));

    expect(acceptProposal).toHaveBeenCalled();
  });

  it('dismiss proposal calls dismissProposal', () => {
    const dismissProposal = vi.fn();
    const store = makeMcpStore({
      pendingServerProposal: {
        name: 'Proposed Server',
        url: 'http://example.com/mcp',
        transportType: 'streamable-http',
        enabled: true,
        headers: {},
        credentialBindingIds: [],
        reconnectPolicy: { maxRetries: 5, baseDelayMs: 1000, maxDelayMs: 30000 },
      },
      dismissProposal,
    });

    renderWithStore(store);
    fireEvent.click(screen.getByRole('button', { name: /dismiss/i }));

    expect(dismissProposal).toHaveBeenCalled();
  });

  it('renders server list', () => {
    const store = makeMcpStore({
      servers: [SERVER_A, SERVER_B],
      connectionStatuses: {
        [SERVER_A.id]: 'disconnected',
        [SERVER_B.id]: 'disconnected',
      },
    });

    renderWithStore(store);

    expect(screen.getByText('GitHub MCP')).toBeInTheDocument();
    expect(screen.getByText('Slack MCP')).toBeInTheDocument();
  });
});
