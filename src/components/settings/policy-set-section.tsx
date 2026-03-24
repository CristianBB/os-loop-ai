'use client';

import { useState, useEffect } from 'react';
import { useAgentDocumentStore } from '@/stores/agent-document-store-context';
import { Button } from '@/components/ui/button';

export function PolicySetSection() {
  const policySet = useAgentDocumentStore((s) => s.policySet);
  const saving = useAgentDocumentStore((s) => s.saving);
  const updatePolicySet = useAgentDocumentStore((s) => s.updatePolicySet);

  const [memoryThresholds, setMemoryThresholds] = useState('');
  const [toolApproval, setToolApproval] = useState('');
  const [dataSensitivity, setDataSensitivity] = useState('');
  const [autonomyLimits, setAutonomyLimits] = useState('');
  const [dirty, setDirty] = useState(false);
  const [jsonError, setJsonError] = useState<string | null>(null);

  useEffect(() => {
    if (policySet) {
      setMemoryThresholds(JSON.stringify(policySet.memoryAcceptanceThresholds, null, 2));
      setToolApproval(JSON.stringify(policySet.toolApprovalRequirements, null, 2));
      setDataSensitivity(JSON.stringify(policySet.dataSensitivityClassifications, null, 2));
      setAutonomyLimits(JSON.stringify(policySet.autonomyLimits, null, 2));
      setDirty(false);
      setJsonError(null);
    }
  }, [policySet]);

  if (!policySet) return <p className="text-sm text-muted-foreground">Loading...</p>;

  function handleSave() {
    try {
      const patch = {
        memoryAcceptanceThresholds: JSON.parse(memoryThresholds),
        toolApprovalRequirements: JSON.parse(toolApproval),
        dataSensitivityClassifications: JSON.parse(dataSensitivity),
        autonomyLimits: JSON.parse(autonomyLimits),
      };
      setJsonError(null);
      void updatePolicySet(patch);
      setDirty(false);
    } catch {
      setJsonError('Invalid JSON in one or more fields.');
    }
  }

  return (
    <div className="space-y-6">
      <p className="text-sm text-muted-foreground">
        Governance rules that control agent behavior — thresholds, approvals, and limits.
      </p>
      <div>
        <label htmlFor="memory-thresholds" className="block text-sm font-medium text-foreground">Memory acceptance thresholds</label>
        <textarea
          id="memory-thresholds"
          value={memoryThresholds}
          onChange={(e) => { setMemoryThresholds(e.target.value); setDirty(true); setJsonError(null); }}
          rows={3}
          className="mt-1 block w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground font-mono resize-y"
        />
      </div>
      <div>
        <label htmlFor="tool-approval" className="block text-sm font-medium text-foreground">Tool approval requirements</label>
        <textarea
          id="tool-approval"
          value={toolApproval}
          onChange={(e) => { setToolApproval(e.target.value); setDirty(true); setJsonError(null); }}
          rows={3}
          className="mt-1 block w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground font-mono resize-y"
        />
      </div>
      <div>
        <label htmlFor="data-sensitivity" className="block text-sm font-medium text-foreground">Data sensitivity classifications</label>
        <textarea
          id="data-sensitivity"
          value={dataSensitivity}
          onChange={(e) => { setDataSensitivity(e.target.value); setDirty(true); setJsonError(null); }}
          rows={3}
          className="mt-1 block w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground font-mono resize-y"
        />
      </div>
      <div>
        <label htmlFor="autonomy-limits" className="block text-sm font-medium text-foreground">Autonomy limits</label>
        <textarea
          id="autonomy-limits"
          value={autonomyLimits}
          onChange={(e) => { setAutonomyLimits(e.target.value); setDirty(true); setJsonError(null); }}
          rows={3}
          className="mt-1 block w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground font-mono resize-y"
        />
      </div>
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
