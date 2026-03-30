'use client';

import { useState, useEffect } from 'react';
import { useAgentDocumentStore } from '@/stores/agent-document-store-context';
import { Button } from '@/components/ui/button';
import { StringListEditor } from './string-list-editor';

export function UserModelSection() {
  const userModel = useAgentDocumentStore((s) => s.userModel);
  const saving = useAgentDocumentStore((s) => s.saving);
  const updateUserModel = useAgentDocumentStore((s) => s.updateUserModel);

  const [contextJson, setContextJson] = useState('');
  const [preferencesJson, setPreferencesJson] = useState('');
  const [communicationPatterns, setCommunicationPatterns] = useState<string[]>([]);
  const [expertiseAreas, setExpertiseAreas] = useState<string[]>([]);
  const [dirty, setDirty] = useState(false);
  const [jsonError, setJsonError] = useState<string | null>(null);

  useEffect(() => {
    if (userModel) {
      setContextJson(JSON.stringify(userModel.context, null, 2));
      setPreferencesJson(JSON.stringify(userModel.preferences, null, 2));
      setCommunicationPatterns([...userModel.communicationPatterns]);
      setExpertiseAreas([...userModel.expertiseAreas]);
      setDirty(false);
      setJsonError(null);
    }
  }, [userModel]);

  if (!userModel) return <p className="text-sm text-muted-foreground">Loading...</p>;

  function handleSave() {
    try {
      const context = JSON.parse(contextJson);
      const preferences = JSON.parse(preferencesJson);
      setJsonError(null);
      void updateUserModel({ context, preferences, communicationPatterns, expertiseAreas });
      setDirty(false);
    } catch {
      setJsonError('Invalid JSON in context or preferences fields.');
    }
  }

  return (
    <div className="space-y-6">
      <p className="text-sm text-muted-foreground">
        What the agent knows about you — built up from conversations.
      </p>
      <div>
        <label htmlFor="user-context" className="block text-sm font-medium text-foreground">Context (JSON)</label>
        <p className="text-xs text-muted-foreground mb-1">Personal context: name, role, etc.</p>
        <textarea
          id="user-context"
          value={contextJson}
          onChange={(e) => { setContextJson(e.target.value); setDirty(true); setJsonError(null); }}
          rows={4}
          className="mt-1 block w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground font-mono resize-y"
        />
      </div>
      <div>
        <label htmlFor="user-preferences" className="block text-sm font-medium text-foreground">Preferences (JSON)</label>
        <p className="text-xs text-muted-foreground mb-1">Stated preferences: theme, verbosity, etc.</p>
        <textarea
          id="user-preferences"
          value={preferencesJson}
          onChange={(e) => { setPreferencesJson(e.target.value); setDirty(true); setJsonError(null); }}
          rows={4}
          className="mt-1 block w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground font-mono resize-y"
        />
      </div>
      <StringListEditor label="Communication patterns" items={communicationPatterns} onChange={(v) => { setCommunicationPatterns(v); setDirty(true); }} />
      <StringListEditor label="Expertise areas" items={expertiseAreas} onChange={(v) => { setExpertiseAreas(v); setDirty(true); }} />
      {jsonError && (
        <div className="rounded-md bg-destructive/10 p-3" role="alert">
          <p className="text-sm text-destructive">{jsonError}</p>
        </div>
      )}
      <Button onClick={handleSave} disabled={!dirty || saving} size="sm">
        {saving ? 'Saving...' : 'Save'}
      </Button>
    </div>
  );
}
