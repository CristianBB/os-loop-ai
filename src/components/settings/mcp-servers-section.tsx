'use client';

import { useState, useEffect, useCallback } from 'react';
import { useMcpStore } from '@/stores/mcp-store-context';
import { cn } from '@/lib/ui/cn';
import type { McpTransportType, McpServerConnectionStatus } from '@/types';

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

  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [newTransport, setNewTransport] = useState<McpTransportType>('streamable-http');

  const [editingServerId, setEditingServerId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editUrl, setEditUrl] = useState('');
  const [editTransport, setEditTransport] = useState<McpTransportType>('streamable-http');

  const [expandedServerId, setExpandedServerId] = useState<string | null>(null);

  useEffect(() => {
    void loadServers();
  }, [loadServers]);

  const handleAdd = useCallback(async () => {
    if (!newName.trim() || !newUrl.trim()) return;

    await addServer({
      name: newName.trim(),
      url: newUrl.trim(),
      transportType: newTransport,
      enabled: true,
      headers: {},
      credentialBindingIds: [],
      reconnectPolicy: { maxRetries: 5, baseDelayMs: 1000, maxDelayMs: 30000 },
    });

    setNewName('');
    setNewUrl('');
    setNewTransport('streamable-http');
    setShowAddForm(false);
  }, [newName, newUrl, newTransport, addServer]);

  const handleStartEdit = useCallback(
    (serverId: string) => {
      const server = servers.find((s) => s.id === serverId);
      if (!server) return;
      setEditingServerId(serverId);
      setEditName(server.name);
      setEditUrl(server.url);
      setEditTransport(server.transportType);
    },
    [servers],
  );

  const handleSaveEdit = useCallback(async () => {
    if (!editingServerId || !editName.trim() || !editUrl.trim()) return;

    await updateServer(editingServerId, {
      name: editName.trim(),
      url: editUrl.trim(),
      transportType: editTransport,
    });

    setEditingServerId(null);
  }, [editingServerId, editName, editUrl, editTransport, updateServer]);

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
