'use client';

import { useState, useEffect } from 'react';
import { useAgentDocumentStore } from '@/stores/agent-document-store-context';
import { Button } from '@/components/ui/button';
import { StringListEditor } from './string-list-editor';

export function IdentitySection() {
  const identity = useAgentDocumentStore((s) => s.identity);
  const saving = useAgentDocumentStore((s) => s.saving);
  const updateIdentity = useAgentDocumentStore((s) => s.updateIdentity);

  const [roleDefinition, setRoleDefinition] = useState('');
  const [traits, setTraits] = useState<string[]>([]);
  const [behavioralAnchors, setBehavioralAnchors] = useState<string[]>([]);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (identity) {
      setRoleDefinition(identity.roleDefinition);
      setTraits([...identity.traits]);
      setBehavioralAnchors([...identity.behavioralAnchors]);
      setDirty(false);
    }
  }, [identity]);

  if (!identity) return <p className="text-sm text-muted-foreground">Loading...</p>;

  function handleSave() {
    void updateIdentity({ roleDefinition, traits, behavioralAnchors });
    setDirty(false);
  }

  return (
    <div className="space-y-6">
      <p className="text-sm text-muted-foreground">
        Core identity — defines the agent&apos;s role, personality traits, and behavioral anchors.
      </p>
      <div>
        <label htmlFor="role-definition" className="block text-sm font-medium text-foreground">Role definition</label>
        <textarea
          id="role-definition"
          value={roleDefinition}
          onChange={(e) => { setRoleDefinition(e.target.value); setDirty(true); }}
          rows={2}
          className="mt-1 block w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground resize-y"
        />
      </div>
      <StringListEditor label="Traits" items={traits} onChange={(v) => { setTraits(v); setDirty(true); }} />
      <StringListEditor label="Behavioral anchors" items={behavioralAnchors} onChange={(v) => { setBehavioralAnchors(v); setDirty(true); }} />
      <Button onClick={handleSave} disabled={!dirty || saving} size="sm">
        {saving ? 'Saving...' : 'Save'}
      </Button>
    </div>
  );
}
