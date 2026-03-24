'use client';

import { useState, useEffect } from 'react';
import { useAgentDocumentStore } from '@/stores/agent-document-store-context';
import { Button } from '@/components/ui/button';
import { StringListEditor } from './string-list-editor';

export function SoulSection() {
  const soul = useAgentDocumentStore((s) => s.soul);
  const saving = useAgentDocumentStore((s) => s.saving);
  const updateSoul = useAgentDocumentStore((s) => s.updateSoul);

  const [principles, setPrinciples] = useState<string[]>([]);
  const [values, setValues] = useState<string[]>([]);
  const [ethicalBoundaries, setEthicalBoundaries] = useState<string[]>([]);
  const [toneGuidelines, setToneGuidelines] = useState<string[]>([]);
  const [personalityConstraints, setPersonalityConstraints] = useState<string[]>([]);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (soul) {
      setPrinciples([...soul.principles]);
      setValues([...soul.values]);
      setEthicalBoundaries([...soul.ethicalBoundaries]);
      setToneGuidelines([...soul.toneGuidelines]);
      setPersonalityConstraints([...soul.personalityConstraints]);
      setDirty(false);
    }
  }, [soul]);

  if (!soul) return <p className="text-sm text-muted-foreground">Loading...</p>;

  function handleSave() {
    void updateSoul({ principles, values, ethicalBoundaries, toneGuidelines, personalityConstraints });
    setDirty(false);
  }

  return (
    <div className="space-y-6">
      <p className="text-sm text-muted-foreground">
        The agent&apos;s values, principles, tone, and personality constraints.
      </p>
      <StringListEditor label="Principles" items={principles} onChange={(v) => { setPrinciples(v); setDirty(true); }} />
      <StringListEditor label="Values" items={values} onChange={(v) => { setValues(v); setDirty(true); }} />
      <StringListEditor label="Ethical boundaries" items={ethicalBoundaries} onChange={(v) => { setEthicalBoundaries(v); setDirty(true); }} />
      <StringListEditor label="Tone guidelines" description="How the agent should communicate" items={toneGuidelines} onChange={(v) => { setToneGuidelines(v); setDirty(true); }} />
      <StringListEditor label="Personality constraints" items={personalityConstraints} onChange={(v) => { setPersonalityConstraints(v); setDirty(true); }} />
      <Button onClick={handleSave} disabled={!dirty || saving} size="sm">
        {saving ? 'Saving...' : 'Save'}
      </Button>
    </div>
  );
}
