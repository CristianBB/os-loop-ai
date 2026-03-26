import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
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

const SERVER_WITH_HEADERS: McpServerConfig = {
  id: '01942e8f-0001-7000-8000-000000000010' as UUIDv7,
  name: 'Google Cloud MCP',
  url: 'https://cloudaicompanion.googleapis.com/v1/extensions/mcp/sse',
  transportType: 'sse',
  enabled: true,
  headers: { 'X-Api-Key': 'abc123', Accept: 'text/event-stream' },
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

describe('McpServersSection — headers editor', () => {
  it('adds a server with custom headers', async () => {
    const addServer = vi.fn().mockResolvedValue({
      id: '01942e8f-0001-7000-8000-000000000099' as UUIDv7,
    });
    const store = makeMcpStore({ addServer });

    renderWithStore(store);

    // Open add form
    fireEvent.click(screen.getByRole('button', { name: /add server/i }));

    // Fill basic fields
    fireEvent.change(screen.getByLabelText(/server name/i), {
      target: { value: 'Test Server' },
    });
    fireEvent.change(screen.getByLabelText(/^url$/i), {
      target: { value: 'https://test.example.com/mcp' },
    });

    // Open authentication section and add a header
    fireEvent.click(screen.getByText(/authentication/i));
    fireEvent.click(screen.getByRole('button', { name: /add header/i }));

    // Fill header key and value
    const keyInputs = screen.getAllByPlaceholderText(/header name/i);
    const valueInputs = screen.getAllByPlaceholderText(/header value/i);
    fireEvent.change(keyInputs[0], { target: { value: 'Authorization' } });
    fireEvent.change(valueInputs[0], { target: { value: 'Bearer my-token' } });

    // Submit
    fireEvent.click(screen.getByRole('button', { name: /^add$/i }));

    await waitFor(() => {
      expect(addServer).toHaveBeenCalledWith(
        expect.objectContaining({
          headers: { Authorization: 'Bearer my-token' },
        }),
      );
    });
  });

  it('populates header editor from existing server headers on edit', async () => {
    const store = makeMcpStore({
      servers: [SERVER_WITH_HEADERS],
      connectionStatuses: { [SERVER_WITH_HEADERS.id]: 'disconnected' },
    });

    renderWithStore(store);

    // Click Edit button
    fireEvent.click(screen.getByRole('button', { name: /edit/i }));

    // Authentication section auto-opens when headers exist
    // Existing headers should be populated
    const keyInputs = screen.getAllByPlaceholderText(/header name/i);
    const valueInputs = screen.getAllByPlaceholderText(/header value/i);
    expect(keyInputs).toHaveLength(2);
    expect((keyInputs[0] as HTMLInputElement).value).toBe('X-Api-Key');
    expect((valueInputs[0] as HTMLInputElement).value).toBe('abc123');
    expect((keyInputs[1] as HTMLInputElement).value).toBe('Accept');
    expect((valueInputs[1] as HTMLInputElement).value).toBe('text/event-stream');
  });

  it('saves updated headers on edit', async () => {
    const updateServer = vi.fn();
    const store = makeMcpStore({
      servers: [SERVER_WITH_HEADERS],
      connectionStatuses: { [SERVER_WITH_HEADERS.id]: 'disconnected' },
      updateServer,
    });

    renderWithStore(store);

    // Click Edit
    fireEvent.click(screen.getByRole('button', { name: /edit/i }));

    // Authentication section auto-opens when headers exist

    // Modify the first header value
    const valueInputs = screen.getAllByPlaceholderText(/header value/i);
    fireEvent.change(valueInputs[0], { target: { value: 'new-key-value' } });

    // Save
    fireEvent.click(screen.getByRole('button', { name: /save/i }));

    await waitFor(() => {
      expect(updateServer).toHaveBeenCalledWith(
        SERVER_WITH_HEADERS.id,
        expect.objectContaining({
          headers: { 'X-Api-Key': 'new-key-value', Accept: 'text/event-stream' },
        }),
      );
    });
  });

  it('filters out empty header keys on add', async () => {
    const addServer = vi.fn().mockResolvedValue({
      id: '01942e8f-0001-7000-8000-000000000099' as UUIDv7,
    });
    const store = makeMcpStore({ addServer });

    renderWithStore(store);

    // Open add form
    fireEvent.click(screen.getByRole('button', { name: /add server/i }));
    fireEvent.change(screen.getByLabelText(/server name/i), {
      target: { value: 'Test' },
    });
    fireEvent.change(screen.getByLabelText(/^url$/i), {
      target: { value: 'https://test.example.com' },
    });

    // Open auth section and add two headers, one with empty key
    fireEvent.click(screen.getByText(/authentication/i));
    fireEvent.click(screen.getByRole('button', { name: /add header/i }));
    fireEvent.click(screen.getByRole('button', { name: /add header/i }));

    const keyInputs = screen.getAllByPlaceholderText(/header name/i);
    const valueInputs = screen.getAllByPlaceholderText(/header value/i);
    fireEvent.change(keyInputs[0], { target: { value: 'X-Valid' } });
    fireEvent.change(valueInputs[0], { target: { value: 'value1' } });
    // Leave keyInputs[1] empty
    fireEvent.change(valueInputs[1], { target: { value: 'value2' } });

    fireEvent.click(screen.getByRole('button', { name: /^add$/i }));

    await waitFor(() => {
      expect(addServer).toHaveBeenCalledWith(
        expect.objectContaining({
          headers: { 'X-Valid': 'value1' },
        }),
      );
    });
  });

  it('shows header count in proposal banner when headers exist', () => {
    const store = makeMcpStore({
      pendingServerProposal: {
        name: 'Auth Server',
        url: 'https://auth.example.com/mcp',
        transportType: 'sse',
        enabled: true,
        headers: { Authorization: 'Bearer tok', 'X-Custom': 'val' },
        credentialBindingIds: [],
        reconnectPolicy: { maxRetries: 5, baseDelayMs: 1000, maxDelayMs: 30000 },
      },
    });

    renderWithStore(store);

    expect(screen.getByText(/2 custom header/i)).toBeInTheDocument();
  });
});
