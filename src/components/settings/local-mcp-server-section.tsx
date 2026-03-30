'use client';

import { useState, useEffect, useCallback } from 'react';
import { useLocalMcpServerStore } from '@/stores/local-mcp-server-store-context';
import { cn } from '@/lib/ui/cn';

const REQUEST_TYPE_COLORS: Record<string, string> = {
  tool_call: 'bg-blue-500/10 text-blue-600',
  tool_denied: 'bg-red-500/10 text-red-600',
  resource_read: 'bg-green-500/10 text-green-600',
  resource_denied: 'bg-red-500/10 text-red-600',
};

const REQUEST_TYPE_LABELS: Record<string, string> = {
  tool_call: 'Tool Call',
  tool_denied: 'Tool Denied',
  resource_read: 'Resource Read',
  resource_denied: 'Resource Denied',
};

export function LocalMcpServerSection() {
  const running = useLocalMcpServerStore((s) => s.running);
  const exposedTools = useLocalMcpServerStore((s) => s.exposedTools);
  const exposedResources = useLocalMcpServerStore((s) => s.exposedResources);
  const recentRequests = useLocalMcpServerStore((s) => s.recentRequests);
  const loading = useLocalMcpServerStore((s) => s.loading);
  const error = useLocalMcpServerStore((s) => s.error);
  const start = useLocalMcpServerStore((s) => s.start);
  const stop = useLocalMcpServerStore((s) => s.stop);
  const loadExposure = useLocalMcpServerStore((s) => s.loadExposure);
  const updateExposure = useLocalMcpServerStore((s) => s.updateExposure);

  const [newToolName, setNewToolName] = useState('');
  const [newResourceUri, setNewResourceUri] = useState('');

  useEffect(() => {
    void loadExposure();
  }, [loadExposure]);

  const handleAddTool = useCallback(() => {
    const trimmed = newToolName.trim();
    if (!trimmed || exposedTools.includes(trimmed)) return;
    void updateExposure([...exposedTools, trimmed], exposedResources);
    setNewToolName('');
  }, [newToolName, exposedTools, exposedResources, updateExposure]);

  const handleRemoveTool = useCallback(
    (toolName: string) => {
      void updateExposure(
        exposedTools.filter((t) => t !== toolName),
        exposedResources,
      );
    },
    [exposedTools, exposedResources, updateExposure],
  );

  const handleAddResource = useCallback(() => {
    const trimmed = newResourceUri.trim();
    if (!trimmed || exposedResources.includes(trimmed)) return;
    void updateExposure(exposedTools, [...exposedResources, trimmed]);
    setNewResourceUri('');
  }, [newResourceUri, exposedTools, exposedResources, updateExposure]);

  const handleRemoveResource = useCallback(
    (uri: string) => {
      void updateExposure(
        exposedTools,
        exposedResources.filter((r) => r !== uri),
      );
    },
    [exposedTools, exposedResources, updateExposure],
  );

  const displayedRequests = recentRequests.slice(0, 20);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-foreground">Local MCP Server</h3>
          <p className="text-xs text-muted-foreground mt-1">
            Expose tools and resources to external MCP clients connecting to this instance.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <span
              className={cn('h-2 w-2 rounded-full', running ? 'bg-green-500' : 'bg-gray-400')}
            />
            {running ? 'Running' : 'Stopped'}
          </span>
          <button
            onClick={running ? stop : start}
            className={cn(
              'px-3 py-1.5 text-xs font-medium rounded-md',
              running
                ? 'border border-destructive/30 text-destructive hover:bg-destructive/10'
                : 'bg-primary text-primary-foreground hover:bg-primary/90',
            )}
          >
            {running ? 'Stop' : 'Start'}
          </button>
        </div>
      </div>

      {error && (
        <div className="text-xs text-destructive bg-destructive/10 rounded-md p-3">{error}</div>
      )}

      {loading && (
        <div className="text-sm text-muted-foreground">Loading exposure configuration...</div>
      )}

      {/* Exposed Tools */}
      <div className="border border-border rounded-lg p-4 space-y-3">
        <h4 className="text-xs font-semibold text-foreground">Exposed Tools</h4>
        {exposedTools.length === 0 ? (
          <p className="text-xs text-muted-foreground">No tools exposed.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {exposedTools.map((tool) => (
              <span
                key={tool}
                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-mono bg-muted rounded-md text-foreground"
              >
                {tool}
                <button
                  onClick={() => handleRemoveTool(tool)}
                  className="ml-1 text-muted-foreground hover:text-destructive"
                  aria-label={`Remove ${tool}`}
                >
                  &times;
                </button>
              </span>
            ))}
          </div>
        )}
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={newToolName}
            onChange={(e) => setNewToolName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleAddTool();
            }}
            placeholder="Tool name"
            className="flex-1 px-3 py-1.5 text-sm border border-input rounded-md bg-background text-foreground"
          />
          <button
            onClick={handleAddTool}
            disabled={!newToolName.trim()}
            className="px-3 py-1.5 text-xs font-medium bg-primary text-primary-foreground rounded-md hover:bg-primary/90 disabled:opacity-50"
          >
            Add
          </button>
        </div>
      </div>

      {/* Exposed Resources */}
      <div className="border border-border rounded-lg p-4 space-y-3">
        <h4 className="text-xs font-semibold text-foreground">Exposed Resources</h4>
        {exposedResources.length === 0 ? (
          <p className="text-xs text-muted-foreground">No resources exposed.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {exposedResources.map((uri) => (
              <span
                key={uri}
                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-mono bg-muted rounded-md text-foreground"
              >
                {uri}
                <button
                  onClick={() => handleRemoveResource(uri)}
                  className="ml-1 text-muted-foreground hover:text-destructive"
                  aria-label={`Remove ${uri}`}
                >
                  &times;
                </button>
              </span>
            ))}
          </div>
        )}
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={newResourceUri}
            onChange={(e) => setNewResourceUri(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleAddResource();
            }}
            placeholder="Resource URI"
            className="flex-1 px-3 py-1.5 text-sm border border-input rounded-md bg-background text-foreground"
          />
          <button
            onClick={handleAddResource}
            disabled={!newResourceUri.trim()}
            className="px-3 py-1.5 text-xs font-medium bg-primary text-primary-foreground rounded-md hover:bg-primary/90 disabled:opacity-50"
          >
            Add
          </button>
        </div>
      </div>

      {/* Recent Inbound Requests */}
      <div className="border border-border rounded-lg p-4 space-y-3">
        <h4 className="text-xs font-semibold text-foreground">Recent Inbound Requests</h4>
        {displayedRequests.length === 0 ? (
          <p className="text-xs text-muted-foreground">No recent requests.</p>
        ) : (
          <div className="space-y-1.5 max-h-80 overflow-y-auto">
            {displayedRequests.map((req, idx) => (
              <div
                key={`${req.timestamp}-${idx}`}
                className="flex items-center gap-3 px-3 py-2 bg-muted/30 rounded-md text-xs"
              >
                <span className="text-muted-foreground whitespace-nowrap font-mono">
                  {new Date(req.timestamp).toLocaleTimeString()}
                </span>
                <span
                  className={cn(
                    'px-1.5 py-0.5 rounded text-[10px] font-medium whitespace-nowrap',
                    REQUEST_TYPE_COLORS[req.type] ?? 'bg-muted text-muted-foreground',
                  )}
                >
                  {REQUEST_TYPE_LABELS[req.type] ?? req.type}
                </span>
                <span className="font-mono text-foreground truncate">{req.name}</span>
                <span
                  className={cn(
                    'ml-auto text-[10px] font-medium',
                    req.success ? 'text-green-600' : 'text-red-600',
                  )}
                >
                  {req.success ? 'OK' : 'ERR'}
                </span>
                {req.error && (
                  <span className="text-[10px] text-destructive truncate max-w-32">
                    {req.error}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
