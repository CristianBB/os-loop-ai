'use client';

import { useState, useEffect } from 'react';
import { GeneralSettingsSection } from './general-settings-section';
import { CompactionSettingsSection } from './compaction-settings-section';
import { MemorySettingsSection } from './memory-settings-section';
import { SyncPreferencesSection } from './sync-preferences-section';
import { DangerZoneSection } from './danger-zone-section';
import { AgentDocumentsSection } from './agent-documents-section';
import { McpServersSection } from './mcp-servers-section';
import { LocalMcpServerSection } from './local-mcp-server-section';
import { FileAccessSection } from './file-access-section';
import { LongRunningTasksSection } from './long-running-tasks-section';
import { SchedulerSection } from './scheduler-section';
import { CapabilityOverviewSection } from './capability-overview-section';
import { BridgeSettingsSection } from './bridge-settings-section';
import { useSettingsStore } from '@/stores/settings-store-context';
import { cn } from '@/lib/ui/cn';

const TABS = [
  { id: 'general', label: 'General' },
  { id: 'agent-documents', label: 'Agent Documents' },
  { id: 'mcp-servers', label: 'MCP Servers' },
  { id: 'local-mcp-server', label: 'Local MCP Server' },
  { id: 'file-access', label: 'File Access' },
  { id: 'long-running-tasks', label: 'Long-Running Tasks' },
  { id: 'scheduler', label: 'Scheduler' },
  { id: 'capabilities', label: 'Capabilities' },
  { id: 'bridge', label: 'Bridge' },
  { id: 'compaction', label: 'Compaction' },
  { id: 'memory', label: 'Memory' },
  { id: 'sync', label: 'Sync' },
  { id: 'danger', label: 'Danger Zone' },
] as const;

type TabId = (typeof TABS)[number]['id'];

export function SettingsView() {
  const loadSettings = useSettingsStore((s) => s.loadSettings);
  const [activeTab, setActiveTab] = useState<TabId>('general');

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-border px-6 pt-6 pb-0">
        <h1 className="text-lg font-semibold text-foreground mb-4">Settings</h1>
        <div role="tablist" className="flex gap-1 overflow-x-auto">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'px-3 py-2 text-sm font-medium rounded-t-md transition-colors whitespace-nowrap',
                activeTab === tab.id
                  ? 'bg-background text-foreground border border-b-0 border-border'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-auto p-6">
        {activeTab === 'general' && <GeneralSettingsSection />}
        {activeTab === 'agent-documents' && <AgentDocumentsSection />}
        {activeTab === 'mcp-servers' && <McpServersSection />}
        {activeTab === 'local-mcp-server' && <LocalMcpServerSection />}
        {activeTab === 'file-access' && <FileAccessSection />}
        {activeTab === 'long-running-tasks' && <LongRunningTasksSection />}
        {activeTab === 'scheduler' && <SchedulerSection />}
        {activeTab === 'capabilities' && <CapabilityOverviewSection />}
        {activeTab === 'bridge' && <BridgeSettingsSection />}
        {activeTab === 'compaction' && <CompactionSettingsSection />}
        {activeTab === 'memory' && <MemorySettingsSection />}
        {activeTab === 'sync' && <SyncPreferencesSection />}
        {activeTab === 'danger' && <DangerZoneSection />}
      </div>
    </div>
  );
}
