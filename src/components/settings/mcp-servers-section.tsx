'use client';

import { useState, useEffect, useCallback } from 'react';
import { useMcpStore } from '@/stores/mcp-store-context';
import { useVaultStore } from '@/stores/vault-store-context';
import { cn } from '@/lib/ui/cn';
import type { McpTransportType, McpServerConnectionStatus, UUIDv7 } from '@/types';

interface HeaderRow {
  key: string;
  value: string;
}

const STATUS_COLORS: Record<McpServerConnectionStatus, string> = {
  connected: 'bg-green-500',
  connecting: 'bg-yellow-500',
  reconnecting: 'bg-yellow-500',
  disconnected: 'bg-gray-400',
  error: 'bg-red-500',
};

const STATUS_LABELS: Record<McpServerConnectionStatus, string> = {
  connected: 'Connected',
  connecting: 'Connecting...',
  reconnecting: 'Reconnecting...',
  disconnected: 'Disconnected',
  error: 'Error',
};

function ConnectionStatusBadge({ status }: { status: McpServerConnectionStatus }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
      <span className={`h-2 w-2 rounded-full ${STATUS_COLORS[status]}`} />
      {STATUS_LABELS[status]}
    </span>
  );
}

function headersToRecord(rows: HeaderRow[]): Record<string, string> {
  return Object.fromEntries(
    rows.filter((h) => h.key.trim()).map((h) => [h.key.trim(), h.value]),
  );
}

function recordToRows(headers: Record<string, string>): HeaderRow[] {
  return Object.entries(headers).map(([key, value]) => ({ key, value }));
}

function HeadersEditor({
  headers,
  onChange,
}: {
  headers: HeaderRow[];
  onChange: (headers: HeaderRow[]) => void;
}) {
  return (
    <div className="space-y-2">
      <span className="text-xs font-medium text-muted-foreground">Custom Headers</span>
      {headers.map((row, idx) => (
        <div key={idx} className="flex items-center gap-2">
          <input
            type="text"
            value={row.key}
            onChange={(e) => {
              const next = [...headers];
              next[idx] = { ...next[idx], key: e.target.value };
              onChange(next);
            }}
            placeholder="Header name"
            className="flex-1 px-2 py-1 text-xs border border-input rounded-md bg-background text-foreground"
          />
          <input
            type="text"
            value={row.value}
            onChange={(e) => {
              const next = [...headers];
              next[idx] = { ...next[idx], value: e.target.value };
              onChange(next);
            }}
            placeholder="Header value"
            className="flex-1 px-2 py-1 text-xs border border-input rounded-md bg-background text-foreground"
          />
          <button
            onClick={() => onChange(headers.filter((_, i) => i !== idx))}
            className="px-1.5 py-0.5 text-xs text-destructive border border-destructive/30 rounded hover:bg-destructive/10"
          >
            Remove
          </button>
        </div>
      ))}
      <button
        onClick={() => onChange([...headers, { key: '', value: '' }])}
        className="text-xs text-primary hover:underline"
      >
        Add Header
      </button>
    </div>
  );
}

function CredentialBindingEditor({
  serverId,
  credentialBindingIds,
  secrets,
  bindings,
  onBind,
  onUnbind,
}: {
  serverId: string;
  credentialBindingIds: UUIDv7[];
  secrets: Array<{ id: UUIDv7; name: string }>;
  bindings: Array<{ id: UUIDv7; secretId: UUIDv7; targetType: string; targetId: string }>;
  onBind: (secretId: UUIDv7) => void;
  onUnbind: (bindingId: UUIDv7) => void;
}) {
  const [selectedSecretId, setSelectedSecretId] = useState('');

  const serverBindings = bindings.filter(
    (b) => b.targetType === 'mcp_server' && b.targetId === serverId,
  );

  return (
    <div className="space-y-2 mt-3">
      <span className="text-xs font-medium text-muted-foreground">Bearer Token (from Vault)</span>

      {/* Existing bindings */}
      {serverBindings.map((binding) => {
        const secret = secrets.find((s) => s.id === binding.secretId);
        return (
          <div key={binding.id} className="flex items-center gap-2 text-xs">
            <span className="text-foreground">{secret?.name ?? binding.secretId}</span>
            <button
              onClick={() => onUnbind(binding.id)}
              className="px-1.5 py-0.5 text-xs text-destructive border border-destructive/30 rounded hover:bg-destructive/10"
            >
              Unbind
            </button>
          </div>
        );
      })}

      {/* Add new binding */}
      {secrets.length > 0 && serverBindings.length === 0 && (
        <div className="flex items-center gap-2">
          <label htmlFor={`vault-secret-${serverId}`} className="sr-only">
            Vault Secret
          </label>
          <select
            id={`vault-secret-${serverId}`}
            aria-label="Vault Secret"
            value={selectedSecretId}
            onChange={(e) => setSelectedSecretId(e.target.value)}
            className="flex-1 px-2 py-1 text-xs border border-input rounded-md bg-background text-foreground"
          >
            <option value="">Select a secret...</option>
            {secrets.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <button
            disabled={!selectedSecretId}
            onClick={() => {
              if (selectedSecretId) {
                onBind(selectedSecretId as UUIDv7);
                setSelectedSecretId('');
              }
            }}
            className="px-2 py-1 text-xs font-medium bg-primary text-primary-foreground rounded-md hover:bg-primary/90 disabled:opacity-50"
          >
            Bind Secret
          </button>
        </div>
      )}

      {secrets.length === 0 && (
        <p className="text-xs text-muted-foreground">
          No secrets in Vault. Add a secret in the Vault section first.
        </p>
      )}
    </div>
  );
}

export function McpServersSection() {
  const servers = useMcpStore((s) => s.servers);
  const connectionStatuses = useMcpStore((s) => s.connectionStatuses);
  const serverCapabilities = useMcpStore((s) => s.serverCapabilities);
  const loading = useMcpStore((s) => s.loading);
  const error = useMcpStore((s) => s.error);
  const loadServers = useMcpStore((s) => s.loadServers);
  const addServer = useMcpStore((s) => s.addServer);
  const removeServer = useMcpStore((s) => s.removeServer);
  const updateServer = useMcpStore((s) => s.updateServer);
  const connectServer = useMcpStore((s) => s.connectServer);
  const disconnectServer = useMcpStore((s) => s.disconnectServer);
  const pendingServerProposal = useMcpStore((s) => s.pendingServerProposal);
  const acceptProposal = useMcpStore((s) => s.acceptProposal);
  const dismissProposal = useMcpStore((s) => s.dismissProposal);

  const vaultSecrets = useVaultStore((s) => s.secrets);
  const vaultBindings = useVaultStore((s) => s.bindings);
  const createBinding = useVaultStore((s) => s.createBinding);
  const revokeBinding = useVaultStore((s) => s.revokeBinding);
  const loadVaultSecrets = useVaultStore((s) => s.loadSecrets);
  const loadVaultBindings = useVaultStore((s) => s.loadBindings);

  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [newTransport, setNewTransport] = useState<McpTransportType>('streamable-http');
  const [newHeaders, setNewHeaders] = useState<HeaderRow[]>([]);
  const [newAuthOpen, setNewAuthOpen] = useState(false);

  const [editingServerId, setEditingServerId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editUrl, setEditUrl] = useState('');
  const [editTransport, setEditTransport] = useState<McpTransportType>('streamable-http');
  const [editHeaders, setEditHeaders] = useState<HeaderRow[]>([]);
  const [editAuthOpen, setEditAuthOpen] = useState(false);

  const [expandedServerId, setExpandedServerId] = useState<string | null>(null);

  useEffect(() => {
    void loadServers();
    void loadVaultSecrets();
    void loadVaultBindings();
  }, [loadServers, loadVaultSecrets, loadVaultBindings]);

  const handleAdd = useCallback(async () => {
    if (!newName.trim() || !newUrl.trim()) return;

    try {
      await addServer({
        name: newName.trim(),
        url: newUrl.trim(),
        transportType: newTransport,
        enabled: true,
        headers: headersToRecord(newHeaders),
        credentialBindingIds: [],
        reconnectPolicy: { maxRetries: 5, baseDelayMs: 1000, maxDelayMs: 30000 },
      });
    } catch {
      return;
    }

    setNewName('');
    setNewUrl('');
    setNewTransport('streamable-http');
    setNewHeaders([]);
    setNewAuthOpen(false);
    setShowAddForm(false);
  }, [newName, newUrl, newTransport, newHeaders, addServer]);

  const handleStartEdit = useCallback(
    (serverId: string) => {
      const server = servers.find((s) => s.id === serverId);
      if (!server) return;
      setEditingServerId(serverId);
      setEditName(server.name);
      setEditUrl(server.url);
      setEditTransport(server.transportType);
      setEditHeaders(recordToRows(server.headers));
      const hasHeaders = Object.keys(server.headers).length > 0;
      const hasBindings = server.credentialBindingIds.length > 0;
      setEditAuthOpen(hasHeaders || hasBindings);
    },
    [servers],
  );

  const handleSaveEdit = useCallback(async () => {
    if (!editingServerId || !editName.trim() || !editUrl.trim()) return;

    try {
      await updateServer(editingServerId, {
        name: editName.trim(),
        url: editUrl.trim(),
        transportType: editTransport,
        headers: headersToRecord(editHeaders),
      });
    } catch {
      return;
    }

    setEditingServerId(null);
  }, [editingServerId, editName, editUrl, editTransport, editHeaders, updateServer]);

  const handleBindSecret = useCallback(
    async (serverId: string, secretId: UUIDv7) => {
      await createBinding({
        secretId,
        targetType: 'mcp_server',
        targetId: serverId,
        scope: 'bearer_token',
        allowedDomains: [],
        allowedTools: [],
      });
      await loadVaultBindings();
    },
    [createBinding, loadVaultBindings],
  );

  const handleUnbindSecret = useCallback(
    async (bindingId: UUIDv7) => {
      await revokeBinding(bindingId);
    },
    [revokeBinding],
  );

  const handleCancelEdit = useCallback(() => {
    setEditingServerId(null);
  }, []);

  const toggleExpand = useCallback(
    (serverId: string) => {
      setExpandedServerId((prev) => (prev === serverId ? null : serverId));
    },
    [],
  );

  if (loading) {
    return <div className="text-sm text-muted-foreground">Loading MCP servers...</div>;
  }

  const proposalHeaderCount = pendingServerProposal
    ? Object.keys(pendingServerProposal.headers).length
    : 0;

  return (
    <div className="space-y-6">
      {/* Agent proposal banner */}
      {pendingServerProposal && (
        <div className="border border-blue-400 bg-blue-500/10 rounded-lg p-4 space-y-3">
          <div className="flex items-start justify-between">
            <div>
              <h4 className="text-sm font-semibold text-foreground">
                Agent Server Proposal
              </h4>
              <p className="text-xs text-muted-foreground mt-1">
                The agent has proposed adding a new MCP server.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => void acceptProposal()}
                className="px-3 py-1.5 text-xs font-medium bg-primary text-primary-foreground rounded-md hover:bg-primary/90"
              >
                Accept
              </button>
              <button
                onClick={dismissProposal}
                className="px-3 py-1.5 text-xs font-medium border border-input rounded-md hover:bg-muted"
              >
                Dismiss
              </button>
            </div>
          </div>
          <div className="text-xs text-muted-foreground space-y-1">
            <div>
              <span className="font-medium text-foreground">Name:</span>{' '}
              {pendingServerProposal.name}
            </div>
            <div>
              <span className="font-medium text-foreground">URL:</span>{' '}
              <span className="font-mono">{pendingServerProposal.url}</span>
            </div>
            <div>
              <span className="font-medium text-foreground">Transport:</span>{' '}
              {pendingServerProposal.transportType}
            </div>
            {proposalHeaderCount > 0 && (
              <div>
                <span className="font-medium text-foreground">Headers:</span>{' '}
                {proposalHeaderCount} custom header{proposalHeaderCount !== 1 ? 's' : ''}
              </div>
            )}
          </div>
        </div>
      )}

      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-foreground">MCP Servers</h3>
          <p className="text-xs text-muted-foreground mt-1">
            Connect to Model Context Protocol servers to give the agent access to external tools.
          </p>
        </div>
        <button
          onClick={() => setShowAddForm(!showAddForm)}
          className="px-3 py-1.5 text-xs font-medium bg-primary text-primary-foreground rounded-md hover:bg-primary/90"
        >
          {showAddForm ? 'Cancel' : 'Add Server'}
        </button>
      </div>

      {error && (
        <div className="text-xs text-destructive bg-destructive/10 rounded-md p-3">{error}</div>
      )}

      {showAddForm && (
        <div className="border border-border rounded-lg p-4 space-y-3 bg-muted/30">
          <div>
            <label htmlFor="mcp-name" className="text-xs font-medium text-foreground block mb-1">
              Server Name
            </label>
            <input
              id="mcp-name"
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g. github"
              className="w-full px-3 py-1.5 text-sm border border-input rounded-md bg-background text-foreground"
            />
          </div>
          <div>
            <label htmlFor="mcp-url" className="text-xs font-medium text-foreground block mb-1">
              URL
            </label>
            <input
              id="mcp-url"
              type="text"
              value={newUrl}
              onChange={(e) => setNewUrl(e.target.value)}
              placeholder="e.g. http://localhost:3100/mcp"
              className="w-full px-3 py-1.5 text-sm border border-input rounded-md bg-background text-foreground"
            />
          </div>
          <div>
            <label htmlFor="mcp-transport" className="text-xs font-medium text-foreground block mb-1">
              Transport
            </label>
            <select
              id="mcp-transport"
              value={newTransport}
              onChange={(e) => setNewTransport(e.target.value as McpTransportType)}
              className="w-full px-3 py-1.5 text-sm border border-input rounded-md bg-background text-foreground"
            >
              <option value="streamable-http">Streamable HTTP</option>
              <option value="sse">SSE</option>
            </select>
          </div>

          {/* Authentication section */}
          <div className="border-t border-border pt-3">
            <button
              type="button"
              onClick={() => setNewAuthOpen(!newAuthOpen)}
              className="text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              Authentication {newAuthOpen ? '\u25B2' : '\u25BC'}
            </button>
            {newAuthOpen && (
              <div className="mt-2 space-y-3">
                <HeadersEditor headers={newHeaders} onChange={setNewHeaders} />
              </div>
            )}
          </div>

          <button
            onClick={() => void handleAdd()}
            disabled={!newName.trim() || !newUrl.trim()}
            className="px-4 py-1.5 text-xs font-medium bg-primary text-primary-foreground rounded-md hover:bg-primary/90 disabled:opacity-50"
          >
            Add
          </button>
        </div>
      )}

      {servers.length === 0 && !showAddForm && (
        <div className="text-sm text-muted-foreground text-center py-8">
          No MCP servers configured. Add one to get started.
        </div>
      )}

      <div className="space-y-3">
        {servers.map((server) => {
          const status = connectionStatuses[server.id] ?? 'disconnected';
          const caps = serverCapabilities[server.id];
          const isConnected = status === 'connected';
          const isEditing = editingServerId === server.id;
          const isExpanded = expandedServerId === server.id;

          return (
            <div
              key={server.id}
              className="border border-border rounded-lg p-4 space-y-2"
            >
              {isEditing ? (
                <div className="space-y-3">
                  <div>
                    <label className="text-xs font-medium text-foreground block mb-1">
                      Server Name
                    </label>
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="w-full px-3 py-1.5 text-sm border border-input rounded-md bg-background text-foreground"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-foreground block mb-1">
                      URL
                    </label>
                    <input
                      type="text"
                      value={editUrl}
                      onChange={(e) => setEditUrl(e.target.value)}
                      className="w-full px-3 py-1.5 text-sm border border-input rounded-md bg-background text-foreground"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-foreground block mb-1">
                      Transport
                    </label>
                    <select
                      value={editTransport}
                      onChange={(e) => setEditTransport(e.target.value as McpTransportType)}
                      className="w-full px-3 py-1.5 text-sm border border-input rounded-md bg-background text-foreground"
                    >
                      <option value="streamable-http">Streamable HTTP</option>
                      <option value="sse">SSE</option>
                    </select>
                  </div>

                  {/* Authentication section (edit) */}
                  <div className="border-t border-border pt-3">
                    <button
                      type="button"
                      onClick={() => setEditAuthOpen(!editAuthOpen)}
                      className="text-xs font-medium text-muted-foreground hover:text-foreground"
                    >
                      Authentication {editAuthOpen ? '\u25B2' : '\u25BC'}
                    </button>
                    {editAuthOpen && (
                      <div className="mt-2 space-y-3">
                        <HeadersEditor headers={editHeaders} onChange={setEditHeaders} />
                        <CredentialBindingEditor
                          serverId={server.id}
                          credentialBindingIds={server.credentialBindingIds}
                          secrets={vaultSecrets}
                          bindings={vaultBindings}
                          onBind={(secretId) => void handleBindSecret(server.id, secretId)}
                          onUnbind={(bindingId) => void handleUnbindSecret(bindingId)}
                        />
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => void handleSaveEdit()}
                      disabled={!editName.trim() || !editUrl.trim()}
                      className="px-4 py-1.5 text-xs font-medium bg-primary text-primary-foreground rounded-md hover:bg-primary/90 disabled:opacity-50"
                    >
                      Save
                    </button>
                    <button
                      onClick={handleCancelEdit}
                      className="px-4 py-1.5 text-xs font-medium border border-input rounded-md hover:bg-muted"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between">
                    <div
                      className={cn(
                        'flex items-center gap-3',
                        isConnected && 'cursor-pointer',
                      )}
                      onClick={() => {
                        if (isConnected) toggleExpand(server.id);
                      }}
                    >
                      <span className="text-sm font-medium text-foreground">{server.name}</span>
                      <ConnectionStatusBadge status={status} />
                      {isConnected && (
                        <span className="text-xs text-muted-foreground">
                          {isExpanded ? '\u25B2' : '\u25BC'}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleStartEdit(server.id)}
                        className="px-2 py-1 text-xs font-medium border border-input rounded-md hover:bg-muted"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() =>
                          void (isConnected
                            ? disconnectServer(server.id)
                            : connectServer(server.id))
                        }
                        className="px-2 py-1 text-xs font-medium border border-input rounded-md hover:bg-muted"
                      >
                        {isConnected ? 'Disconnect' : 'Connect'}
                      </button>
                      <button
                        onClick={() => void removeServer(server.id)}
                        className="px-2 py-1 text-xs font-medium text-destructive border border-destructive/30 rounded-md hover:bg-destructive/10"
                      >
                        Remove
                      </button>
                    </div>
                  </div>

                  <div className="text-xs text-muted-foreground">
                    <span className="font-mono">{server.url}</span>
                    <span className="mx-2">&middot;</span>
                    <span>{server.transportType}</span>
                  </div>

                  {isConnected && caps && (
                    <div className="text-xs text-muted-foreground pt-1 border-t border-border mt-2">
                      {caps.tools.length} tools
                      {caps.resources.length > 0 && <>, {caps.resources.length} resources</>}
                      {caps.prompts.length > 0 && <>, {caps.prompts.length} prompts</>}
                    </div>
                  )}

                  {/* Expanded capability detail */}
                  {isConnected && isExpanded && caps && (
                    <div className="pt-2 border-t border-border mt-2 space-y-4">
                      {caps.tools.length > 0 && (
                        <div>
                          <h5 className="text-xs font-semibold text-foreground mb-2">Tools</h5>
                          <div className="space-y-1.5">
                            {caps.tools.map((tool) => (
                              <div
                                key={tool.name}
                                className="bg-muted/30 rounded-md px-3 py-2"
                              >
                                <span className="text-xs font-medium font-mono text-foreground">
                                  {tool.name}
                                </span>
                                {tool.description && (
                                  <p className="text-xs text-muted-foreground mt-0.5">
                                    {tool.description}
                                  </p>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {caps.resources.length > 0 && (
                        <div>
                          <h5 className="text-xs font-semibold text-foreground mb-2">Resources</h5>
                          <div className="space-y-1.5">
                            {caps.resources.map((resource) => (
                              <div
                                key={resource.uri}
                                className="bg-muted/30 rounded-md px-3 py-2"
                              >
                                <span className="text-xs font-medium text-foreground">
                                  {resource.name}
                                </span>
                                <span className="text-xs text-muted-foreground ml-2 font-mono">
                                  {resource.uri}
                                </span>
                                {resource.description && (
                                  <p className="text-xs text-muted-foreground mt-0.5">
                                    {resource.description}
                                  </p>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {caps.prompts.length > 0 && (
                        <div>
                          <h5 className="text-xs font-semibold text-foreground mb-2">Prompts</h5>
                          <div className="space-y-1.5">
                            {caps.prompts.map((prompt) => (
                              <div
                                key={prompt.name}
                                className="bg-muted/30 rounded-md px-3 py-2"
                              >
                                <span className="text-xs font-medium font-mono text-foreground">
                                  {prompt.name}
                                </span>
                                {prompt.description && (
                                  <p className="text-xs text-muted-foreground mt-0.5">
                                    {prompt.description}
                                  </p>
                                )}
                                {prompt.arguments.length > 0 && (
                                  <div className="mt-1 flex flex-wrap gap-1">
                                    {prompt.arguments.map((arg) => (
                                      <span
                                        key={arg.name}
                                        className={cn(
                                          'inline-block px-1.5 py-0.5 text-[10px] rounded',
                                          arg.required
                                            ? 'bg-primary/10 text-primary'
                                            : 'bg-muted text-muted-foreground',
                                        )}
                                      >
                                        {arg.name}
                                        {arg.required && '*'}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
