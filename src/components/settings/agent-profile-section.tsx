'use client';

import { useState, useEffect } from 'react';
import { useAgentDocumentStore } from '@/stores/agent-document-store-context';
import { Button } from '@/components/ui/button';

export function AgentProfileSection() {
  const profile = useAgentDocumentStore((s) => s.profile);
  const saving = useAgentDocumentStore((s) => s.saving);
  const updateProfile = useAgentDocumentStore((s) => s.updateProfile);

  const [name, setName] = useState('');
  const [bio, setBio] = useState('');
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (profile) {
      setName(profile.name);
      setBio(profile.bio ?? '');
      setDirty(false);
    }
  }, [profile]);

  if (!profile) return <p className="text-sm text-muted-foreground">Loading...</p>;

  function handleSave() {
    void updateProfile({ name, bio: bio || null });
    setDirty(false);
  }

  return (
    <div className="space-y-6">
      <p className="text-sm text-muted-foreground">
        The agent&apos;s public identity — how it introduces itself.
      </p>
      <div>
        <label htmlFor="agent-name" className="block text-sm font-medium text-foreground">Name</label>
        <input
          id="agent-name"
          type="text"
          value={name}
          onChange={(e) => { setName(e.target.value); setDirty(true); }}
          className="mt-1 block w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
        />
      </div>
      <div>
        <label htmlFor="agent-bio" className="block text-sm font-medium text-foreground">Bio</label>
        <textarea
          id="agent-bio"
          value={bio}
          onChange={(e) => { setBio(e.target.value); setDirty(true); }}
          rows={3}
          className="mt-1 block w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground resize-y"
        />
      </div>
      <Button onClick={handleSave} disabled={!dirty || saving} size="sm">
        {saving ? 'Saving...' : 'Save'}
      </Button>
    </div>
  );
}
