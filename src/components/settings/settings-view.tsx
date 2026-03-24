'use client';

import { useState } from 'react';
import { GeneralSettingsSection } from './general-settings-section';
import { ProviderSettingsSection } from './provider-settings-section';
import { CompactionSettingsSection } from './compaction-settings-section';
import { MemorySettingsSection } from './memory-settings-section';
import { UiPreferencesSection } from './ui-preferences-section';
import { SyncPreferencesSection } from './sync-preferences-section';
import { DangerZoneSection } from './danger-zone-section';
import { AgentProfileSection } from './agent-profile-section';
import { IdentitySection } from './identity-section';
import { SoulSection } from './soul-section';
import { UserModelSection } from './user-model-section';
import { PolicySetSection } from './policy-set-section';
import { cn } from '@/lib/ui/cn';

const TABS = [
  { id: 'general', label: 'General' },
  { id: 'providers', label: 'Providers' },
  { id: 'agent', label: 'Agent' },
  { id: 'identity', label: 'Identity' },
  { id: 'soul', label: 'Soul' },
  { id: 'user-model', label: 'User Model' },
  { id: 'policies', label: 'Policies' },
  { id: 'compaction', label: 'Compaction' },
  { id: 'memory', label: 'Memory' },
  { id: 'ui', label: 'UI' },
  { id: 'sync', label: 'Sync' },
  { id: 'danger', label: 'Danger Zone' },
] as const;

type TabId = (typeof TABS)[number]['id'];

export function SettingsView() {
  const [activeTab, setActiveTab] = useState<TabId>('general');

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-border px-6 pt-6 pb-0">
        <h1 className="text-lg font-semibold text-foreground mb-4">Settings</h1>
        <div role="tablist" className="flex gap-1">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'px-3 py-2 text-sm font-medium rounded-t-md transition-colors',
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
        {activeTab === 'providers' && <ProviderSettingsSection />}
        {activeTab === 'agent' && <AgentProfileSection />}
        {activeTab === 'identity' && <IdentitySection />}
        {activeTab === 'soul' && <SoulSection />}
        {activeTab === 'user-model' && <UserModelSection />}
        {activeTab === 'policies' && <PolicySetSection />}
        {activeTab === 'compaction' && <CompactionSettingsSection />}
        {activeTab === 'memory' && <MemorySettingsSection />}
        {activeTab === 'ui' && <UiPreferencesSection />}
        {activeTab === 'sync' && <SyncPreferencesSection />}
        {activeTab === 'danger' && <DangerZoneSection />}
      </div>
    </div>
  );
}
