'use client';

import { useEffect } from 'react';
import { useAgentDocumentStore } from '@/stores/agent-document-store-context';
import { AgentProfileSection } from './agent-profile-section';
import { IdentitySection } from './identity-section';
import { SoulSection } from './soul-section';
import { UserModelSection } from './user-model-section';
import { PolicySetSection } from './policy-set-section';

export function AgentDocumentsSection() {
  const loadAll = useAgentDocumentStore((s) => s.loadAll);
  const loading = useAgentDocumentStore((s) => s.loading);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  if (loading) {
    return <p className="text-sm text-muted-foreground">Loading agent documents...</p>;
  }

  return (
    <div className="space-y-10">
      <section>
        <h3 className="text-base font-semibold text-foreground mb-4">Agent Profile</h3>
        <AgentProfileSection />
      </section>

      <hr className="border-border" />

      <section>
        <h3 className="text-base font-semibold text-foreground mb-4">Identity</h3>
        <IdentitySection />
      </section>

      <hr className="border-border" />

      <section>
        <h3 className="text-base font-semibold text-foreground mb-4">Soul</h3>
        <SoulSection />
      </section>

      <hr className="border-border" />

      <section>
        <h3 className="text-base font-semibold text-foreground mb-4">User Model</h3>
        <UserModelSection />
      </section>

      <hr className="border-border" />

      <section>
        <h3 className="text-base font-semibold text-foreground mb-4">Policies</h3>
        <PolicySetSection />
      </section>
    </div>
  );
}
