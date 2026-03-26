'use client';

import { useState, useEffect, useCallback } from 'react';
import { useMcpStore } from '@/stores/mcp-store-context';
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
  const connectServer = useMcpStore((s) => s.connectServer);
  const disconnectServer = useMcpStore((s) => s.disconnectServer);

  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [newTransport, setNewTransport] = useState<McpTransportType>('streamable-http');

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

  if (loading) {
    return <div className="text-sm text-muted-foreground">Loading MCP servers...</div>;
  }

  return (
    <div className="space-y-6">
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

          return (
            <div
              key={server.id}
              className="border border-border rounded-lg p-4 space-y-2"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="text-sm font-medium text-foreground">{server.name}</span>
                  <ConnectionStatusBadge status={status} />
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => void (isConnected ? disconnectServer(server.id) : connectServer(server.id))}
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
            </div>
          );
        })}
      </div>
    </div>
  );
}
