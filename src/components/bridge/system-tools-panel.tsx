'use client';

import { useEffect, useState } from 'react';
import { useBridgeStore } from '@/stores/bridge-store-context';
import type { BridgeSystemToolEntry } from '@/lib/bridge/contracts';
import { cn } from '@/lib/ui/cn';

const STATUS_COLORS: Record<string, string> = {
  installed: 'bg-green-500',
  not_installed: 'bg-gray-400',
  unknown: 'bg-yellow-500',
};

export function SystemToolsPanel() {
  const bridgeStatus = useBridgeStore((s) => s.bridgeStatus);
  const capabilities = useBridgeStore((s) => s.capabilities);
  const getHttpClient = useBridgeStore((s) => s.getHttpClient);

  const [tools, setTools] = useState<readonly BridgeSystemToolEntry[] | null>(null);
  const [loading, setLoading] = useState(false);

  const bridgeReady =
    bridgeStatus === 'available' && capabilities.includes('system_tools');

  useEffect(() => {
    if (!bridgeReady) return;
    const client = getHttpClient();
    if (!client) return;

    setLoading(true);
    client
      .listSystemTools()
      .then((res) => setTools(res.tools))
      .catch(() => setTools([]))
      .finally(() => setLoading(false));
  }, [bridgeReady, getHttpClient]);

  if (!bridgeReady) {
    return (
      <div data-testid="bridge-required-message" className="rounded-md bg-amber-50 p-4 text-sm text-amber-800">
        Bridge connection with system_tools capability is required to view discovered tools.
      </div>
    );
  }

  if (loading || tools === null) {
    return (
      <div data-testid="system-tools-loading" className="text-sm text-muted-foreground">
        Loading system tools...
      </div>
    );
  }

  if (tools.length === 0) {
    return (
      <div data-testid="system-tools-empty" className="text-sm text-muted-foreground">
        No system tools discovered.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {tools.map((tool) => (
        <div
          key={tool.id}
          data-testid={`system-tool-${tool.id}`}
          className="border border-border rounded-lg p-3 space-y-1"
        >
          <div className="flex items-center gap-2">
            <span className={cn('h-2 w-2 rounded-full', STATUS_COLORS[tool.status] ?? 'bg-gray-400')} />
            <span className="text-sm font-medium text-foreground">{tool.displayName}</span>
          </div>
          <p className="text-xs text-muted-foreground">{tool.status}</p>
          <p className="text-xs text-muted-foreground">
            Version: {tool.version ?? 'N/A'}
          </p>
          <p className="text-xs text-muted-foreground">
            Path: {tool.path ?? 'N/A'}
          </p>
          <p className="text-xs text-muted-foreground">
            Source: {tool.source}
          </p>
        </div>
      ))}
    </div>
  );
}
