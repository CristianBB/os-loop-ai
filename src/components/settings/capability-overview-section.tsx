'use client';

import { useEffect } from 'react';
import { useMcpStore } from '@/stores/mcp-store-context';
import { useLocalMcpServerStore } from '@/stores/local-mcp-server-store-context';
import { useFilesystemStore } from '@/stores/filesystem-store-context';
import { useWakeLockStore } from '@/stores/wake-lock-store-context';
import { useSchedulerStore } from '@/stores/scheduler-store-context';
import { cn } from '@/lib/ui/cn';

function CapabilityCard({
  title,
  value,
  detail,
  statusColor,
}: {
  title: string;
  value: string;
  detail?: string;
  statusColor?: string;
}) {
  return (
    <div className="border border-border rounded-lg p-4">
      <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
        {title}
      </h4>
      <div className="mt-2 flex items-center gap-2">
        {statusColor && <span className={cn('h-2 w-2 rounded-full', statusColor)} />}
        <span className="text-lg font-semibold text-foreground">{value}</span>
      </div>
      {detail && <p className="text-xs text-muted-foreground mt-1">{detail}</p>}
    </div>
  );
}

export function CapabilityOverviewSection() {
  const servers = useMcpStore((s) => s.servers);
  const connectionStatuses = useMcpStore((s) => s.connectionStatuses);
  const serverCapabilities = useMcpStore((s) => s.serverCapabilities);
  const loadServers = useMcpStore((s) => s.loadServers);

  const localRunning = useLocalMcpServerStore((s) => s.running);

  const handles = useFilesystemStore((s) => s.handles);
  const loadHandles = useFilesystemStore((s) => s.loadHandles);

  const wakeLockActive = useWakeLockStore((s) => s.active);

  const tasks = useSchedulerStore((s) => s.tasks);
  const loadTasks = useSchedulerStore((s) => s.loadTasks);

  useEffect(() => {
    void loadServers();
    void loadHandles();
    void loadTasks();
  }, [loadServers, loadHandles, loadTasks]);

  const connectedServers = servers.filter(
    (s) => connectionStatuses[s.id] === 'connected',
  );

  const totalTools = connectedServers.reduce((sum, s) => {
    const caps = serverCapabilities[s.id];
    return sum + (caps?.tools.length ?? 0);
  }, 0);

  const connectedNames = connectedServers.map((s) => s.name).join(', ');
  const enabledTasks = tasks.filter((t) => t.enabled);

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-sm font-semibold text-foreground">Capabilities</h3>
        <p className="text-xs text-muted-foreground mt-1">
          Overview of all active capabilities available to the agent.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        <CapabilityCard
          title="Registered Tools"
          value={String(totalTools)}
          detail={
            totalTools === 0
              ? 'No tools available from connected servers'
              : `From ${connectedServers.length} connected server${connectedServers.length !== 1 ? 's' : ''}`
          }
        />

        <CapabilityCard
          title="Connected MCP Servers"
          value={`${connectedServers.length} / ${servers.length}`}
          detail={connectedNames || 'No servers connected'}
          statusColor={connectedServers.length > 0 ? 'bg-green-500' : 'bg-gray-400'}
        />

        <CapabilityCard
          title="Local MCP Server"
          value={localRunning ? 'Running' : 'Stopped'}
          statusColor={localRunning ? 'bg-green-500' : 'bg-gray-400'}
        />

        <CapabilityCard
          title="Filesystem Handles"
          value={String(handles.length)}
          detail={
            handles.length === 0
              ? 'No handles registered'
              : `${handles.length} handle${handles.length !== 1 ? 's' : ''} registered`
          }
        />

        <CapabilityCard
          title="Wake Lock"
          value={wakeLockActive ? 'Active' : 'Inactive'}
          statusColor={wakeLockActive ? 'bg-green-500' : 'bg-gray-400'}
        />

        <CapabilityCard
          title="Scheduled Tasks"
          value={String(tasks.length)}
          detail={
            tasks.length === 0
              ? 'No tasks scheduled'
              : `${enabledTasks.length} enabled, ${tasks.length - enabledTasks.length} disabled`
          }
        />
      </div>
    </div>
  );
}
