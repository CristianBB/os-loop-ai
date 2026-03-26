'use client';

import { useEffect, useState } from 'react';
import { useAgentDocumentStore } from '@/stores/agent-document-store-context';
import { AgentProfileSection } from './agent-profile-section';
import { IdentitySection } from './identity-section';
import { SoulSection } from './soul-section';
import { UserModelSection } from './user-model-section';
import { PolicySetSection } from './policy-set-section';
import { cn } from '@/lib/ui/cn';

const DOCUMENT_ITEMS = [
  { id: 'agent-profile', label: 'Agent Profile' },
  { id: 'identity', label: 'Identity' },
  { id: 'soul', label: 'Soul' },
  { id: 'user-model', label: 'User Model' },
  { id: 'policies', label: 'Policies' },
] as const;

type DocumentId = (typeof DOCUMENT_ITEMS)[number]['id'];

export function AgentDocumentsSection() {
  const loadAll = useAgentDocumentStore((s) => s.loadAll);
  const loading = useAgentDocumentStore((s) => s.loading);
  const [selectedDoc, setSelectedDoc] = useState<DocumentId>('agent-profile');

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  if (loading) {
    return <p className="text-sm text-muted-foreground">Loading agent documents...</p>;
  }

  return (
    <div className="flex gap-6 min-h-[400px]">
      {/* Sidebar */}
      <nav className="w-[200px] shrink-0 space-y-1" aria-label="Agent documents">
        {DOCUMENT_ITEMS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setSelectedDoc(item.id)}
            className={cn(
              'w-full text-left px-3 py-2 text-sm rounded-md transition-colors',
              selectedDoc === item.id
                ? 'bg-accent text-foreground font-medium'
                : 'text-muted-foreground hover:text-foreground hover:bg-accent/50',
            )}
            data-testid={`doc-nav-${item.id}`}
          >
            {item.label}
          </button>
        ))}
      </nav>

      {/* Detail panel */}
      <div className="flex-1 min-w-0">
        {selectedDoc === 'agent-profile' && <AgentProfileSection />}
        {selectedDoc === 'identity' && <IdentitySection />}
        {selectedDoc === 'soul' && <SoulSection />}
        {selectedDoc === 'user-model' && <UserModelSection />}
        {selectedDoc === 'policies' && <PolicySetSection />}
      </div>
    </div>
  );
}
