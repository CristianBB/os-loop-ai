'use client';

import { useState, useEffect } from 'react';
import { SkillList } from './skill-list';
import { InstalledList } from './installed-list';
import { MarketplaceBrowser } from './marketplace-browser';
import { SkillDetailPanel } from './skill-detail-panel';
import { CreateDraftDialog } from './create-draft-dialog';
import { ImportDialog } from './import-dialog';
import { useSkillStore } from '@/stores/skill-store-context';
import { useSkillStoreApi } from '@/stores/skill-store-context';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/ui/cn';

type Tab = 'my-skills' | 'installed' | 'marketplace';

export function SkillsLayout() {
  const [activeTab, setActiveTab] = useState<Tab>('my-skills');
  const skillStoreApi = useSkillStoreApi();

  useEffect(() => {
    void skillStoreApi.getState().loadPackages();
    void skillStoreApi.getState().loadInstalledRecords();
  }, [skillStoreApi]);
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [showImportDialog, setShowImportDialog] = useState(false);
  const error = useSkillStore((s) => s.error);

  const tabs: Array<{ key: Tab; label: string }> = [
    { key: 'my-skills', label: 'My Skills' },
    { key: 'installed', label: 'Installed' },
    { key: 'marketplace', label: 'Marketplace' },
  ];

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b px-4 py-3">
        <div className="flex gap-1">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={cn(
                'rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
                activeTab === tab.key
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-accent',
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <Button variant="outline" size="sm" onClick={() => setShowImportDialog(true)}>
          Import
        </Button>
      </div>

      {error && (
        <div className="border-b bg-red-50 px-4 py-2 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="flex flex-1 overflow-hidden">
        <div className="w-80 flex-shrink-0 overflow-y-auto border-r p-4">
          {activeTab === 'my-skills' && (
            <SkillList onCreateClick={() => setShowCreateDialog(true)} />
          )}
          {activeTab === 'installed' && <InstalledList />}
          {activeTab === 'marketplace' && <MarketplaceBrowser />}
        </div>

        <div className="flex-1 overflow-y-auto">
          <SkillDetailPanel />
        </div>
      </div>

      <CreateDraftDialog open={showCreateDialog} onClose={() => setShowCreateDialog(false)} />
      <ImportDialog open={showImportDialog} onClose={() => setShowImportDialog(false)} />
    </div>
  );
}
