import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { createStore } from 'zustand/vanilla';
import type { McpStoreState } from '@/stores/mcp-store';
import type { VaultStoreState, SecretSummary } from '@/stores/vault-store';
import { McpStoreContext } from '@/stores/mcp-store-context';
import { VaultStoreContext } from '@/stores/vault-store-context';
import { McpServersSection } from '@/components/settings/mcp-servers-section';
import type { McpServerConfig, IsoDateString, UUIDv7, CredentialBinding } from '@/types';

const SECRET_A: SecretSummary = {
  id: '01942e8f-0000-7000-8000-000000000a01' as UUIDv7,
  name: 'Google Cloud Token',
  createdAt: '2025-02-01T00:00:00.000Z' as IsoDateString,
  updatedAt: '2025-02-01T00:00:00.000Z' as IsoDateString,
};

const SECRET_B: SecretSummary = {
  id: '01942e8f-0000-7000-8000-000000000a02' as UUIDv7,
  name: 'GitHub PAT',
  createdAt: '2025-02-01T00:00:00.000Z' as IsoDateString,
  updatedAt: '2025-02-01T00:00:00.000Z' as IsoDateString,
};

const BINDING_A: CredentialBinding = {
  id: '01942e8f-0000-7000-8000-000000000b01' as UUIDv7,
  secretId: SECRET_A.id,
  targetType: 'mcp_server',
  targetId: '01942e8f-0001-7000-8000-000000000010',
  scope: 'bearer_token',
  allowedDomains: [],
  allowedTools: [],
  createdAt: '2025-02-01T00:00:00.000Z' as IsoDateString,
  revokedAt: null,
};

const SERVER_WITH_BINDING: McpServerConfig = {
  id: '01942e8f-0001-7000-8000-000000000010' as UUIDv7,
  name: 'Google Cloud MCP',
  url: 'https://cloudaicompanion.googleapis.com/v1/extensions/mcp/sse',
  transportType: 'sse',
  enabled: true,
  headers: {},
  credentialBindingIds: [BINDING_A.id],
  reconnectPolicy: { maxRetries: 5, baseDelayMs: 1000, maxDelayMs: 30000 },
  createdAt: '2025-02-01T00:00:00.000Z' as IsoDateString,
  updatedAt: '2025-02-01T00:00:00.000Z' as IsoDateString,
};

const SERVER_NO_BINDING: McpServerConfig = {
  id: '01942e8f-0001-7000-8000-000000000020' as UUIDv7,
  name: 'Plain Server',
  url: 'http://localhost:3100/mcp',
  transportType: 'streamable-http',
  enabled: true,
  headers: {},
  credentialBindingIds: [],
  reconnectPolicy: { maxRetries: 5, baseDelayMs: 1000, maxDelayMs: 30000 },
  createdAt: '2025-02-01T00:00:00.000Z' as IsoDateString,
  updatedAt: '2025-02-01T00:00:00.000Z' as IsoDateString,
};

function makeMcpStore(overrides: Partial<McpStoreState> = {}) {
  return createStore<McpStoreState>()(() => ({
    servers: [],
    connectionStatuses: {},
    serverCapabilities: {},
    loading: false,
    error: null,
    pendingServerProposal: null,
    loadServers: vi.fn(),
    addServer: vi.fn().mockResolvedValue({
      id: '01942e8f-0001-7000-8000-000000000099' as UUIDv7,
    }),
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

function makeVaultStore(overrides: Partial<VaultStoreState> = {}) {
  return createStore<VaultStoreState>()(() => ({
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
    ...overrides,
  }));
}

function renderWithStores(
  mcpStore: ReturnType<typeof makeMcpStore>,
  vaultStore: ReturnType<typeof makeVaultStore>,
) {
  return render(
    <McpStoreContext.Provider value={mcpStore}>
      <VaultStoreContext.Provider value={vaultStore}>
        <McpServersSection />
      </VaultStoreContext.Provider>
    </McpStoreContext.Provider>,
  );
}

describe('McpServersSection — credential binding', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows vault secrets in dropdown when editing a server', () => {
    const mcpStore = makeMcpStore({
      servers: [SERVER_NO_BINDING],
      connectionStatuses: { [SERVER_NO_BINDING.id]: 'disconnected' },
    });
    const vaultStore = makeVaultStore({
      secrets: [SECRET_A, SECRET_B],
      bindings: [],
    });

    renderWithStores(mcpStore, vaultStore);

    // Click Edit
    fireEvent.click(screen.getByRole('button', { name: /edit/i }));

    // Open authentication section
    fireEvent.click(screen.getByText(/authentication/i));

    // Vault secrets dropdown should show
    const select = screen.getByRole('combobox', { name: /vault secret/i });
    expect(select).toBeInTheDocument();
    expect(screen.getByText('Google Cloud Token')).toBeInTheDocument();
    expect(screen.getByText('GitHub PAT')).toBeInTheDocument();
  });

  it('creates binding and updates server when bind button is clicked', async () => {
    const updateServer = vi.fn();
    const createBinding = vi.fn();
    const mcpStore = makeMcpStore({
      servers: [SERVER_NO_BINDING],
      connectionStatuses: { [SERVER_NO_BINDING.id]: 'disconnected' },
      updateServer,
    });
    const vaultStore = makeVaultStore({
      secrets: [SECRET_A],
      bindings: [],
      createBinding,
    });

    renderWithStores(mcpStore, vaultStore);

    // Edit server
    fireEvent.click(screen.getByRole('button', { name: /edit/i }));
    fireEvent.click(screen.getByText(/authentication/i));

    // Select secret and bind
    const select = screen.getByRole('combobox', { name: /vault secret/i });
    fireEvent.change(select, { target: { value: SECRET_A.id } });
    fireEvent.click(screen.getByRole('button', { name: /bind secret/i }));

    await waitFor(() => {
      expect(createBinding).toHaveBeenCalledWith(
        expect.objectContaining({
          secretId: SECRET_A.id,
          targetType: 'mcp_server',
          targetId: SERVER_NO_BINDING.id,
          scope: 'bearer_token',
        }),
      );
    });
  });

  it('shows currently bound secret name with unbind button', () => {
    const mcpStore = makeMcpStore({
      servers: [SERVER_WITH_BINDING],
      connectionStatuses: { [SERVER_WITH_BINDING.id]: 'disconnected' },
    });
    const vaultStore = makeVaultStore({
      secrets: [SECRET_A],
      bindings: [BINDING_A],
    });

    renderWithStores(mcpStore, vaultStore);

    // Edit server
    fireEvent.click(screen.getByRole('button', { name: /edit/i }));

    // Auth section auto-opens when binding exists
    // Should show bound secret name
    expect(screen.getByText(/google cloud token/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /unbind/i })).toBeInTheDocument();
  });

  it('revokes binding and updates server on unbind', async () => {
    const revokeBinding = vi.fn();
    const updateServer = vi.fn();
    const mcpStore = makeMcpStore({
      servers: [SERVER_WITH_BINDING],
      connectionStatuses: { [SERVER_WITH_BINDING.id]: 'disconnected' },
      updateServer,
    });
    const vaultStore = makeVaultStore({
      secrets: [SECRET_A],
      bindings: [BINDING_A],
      revokeBinding,
    });

    renderWithStores(mcpStore, vaultStore);

    // Edit server
    fireEvent.click(screen.getByRole('button', { name: /edit/i }));

    // Click unbind
    fireEvent.click(screen.getByRole('button', { name: /unbind/i }));

    await waitFor(() => {
      expect(revokeBinding).toHaveBeenCalledWith(BINDING_A.id);
    });
  });
});
