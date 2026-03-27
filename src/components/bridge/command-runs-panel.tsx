'use client';

import { useEffect, useState } from 'react';
import { useBridgeStore } from '@/stores/bridge-store-context';
import type { BridgeCommandRunSummary } from '@/lib/bridge/contracts';

const STATUS_COLORS: Record<string, string> = {
  running: 'bg-blue-100 text-blue-800',
  completed: 'bg-green-100 text-green-800',
  failed: 'bg-red-100 text-red-800',
  terminated: 'bg-gray-100 text-gray-600',
};

const KIND_COLORS: Record<string, string> = {
  install: 'bg-purple-100 text-purple-800',
  command: 'bg-slate-100 text-slate-800',
};

export function CommandRunsPanel() {
  const bridgeStatus = useBridgeStore((s) => s.bridgeStatus);
  const capabilities = useBridgeStore((s) => s.capabilities);
  const getHttpClient = useBridgeStore((s) => s.getHttpClient);

  const [runs, setRuns] = useState<readonly BridgeCommandRunSummary[] | null>(null);
  const [loading, setLoading] = useState(false);

  const bridgeReady =
    bridgeStatus === 'available' && capabilities.includes('system_tools');

  useEffect(() => {
    if (!bridgeReady) return;
    const client = getHttpClient();
    if (!client) return;

    setLoading(true);
    client
      .listCommandRuns()
      .then((res) => setRuns(res.runs))
      .catch(() => setRuns([]))
      .finally(() => setLoading(false));
  }, [bridgeReady, getHttpClient]);

  if (!bridgeReady) {
    return (
      <div data-testid="bridge-required-message" className="rounded-md bg-amber-50 p-4 text-sm text-amber-800">
        Bridge connection with system_tools capability is required to view command runs.
      </div>
    );
  }

  if (loading || runs === null) {
    return (
      <div data-testid="command-runs-loading" className="text-sm text-muted-foreground">
        Loading command runs...
      </div>
    );
  }

  if (runs.length === 0) {
    return (
      <div data-testid="command-runs-empty" className="text-sm text-muted-foreground">
        No command runs recorded.
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {runs.map((run) => (
        <div
          key={run.runId}
          data-testid={`command-run-${run.runId}`}
          className="border border-border rounded-lg p-3 flex items-center gap-3"
        >
          <span className={`text-xs px-2 py-0.5 rounded-full ${KIND_COLORS[run.kind] ?? ''}`}>
            {run.kind}
          </span>
          <span className={`text-xs px-2 py-0.5 rounded-full ${STATUS_COLORS[run.status] ?? ''}`}>
            {run.status}
          </span>
          <span className="text-sm font-medium text-foreground flex-1 truncate">
            {run.summary.command}
          </span>
          <span className="text-xs text-muted-foreground">
            {run.finishedAt
              ? new Date(run.finishedAt).toLocaleString()
              : 'Running...'}
          </span>
        </div>
      ))}
    </div>
  );
}
