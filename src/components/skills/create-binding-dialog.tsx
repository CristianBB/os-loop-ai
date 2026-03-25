'use client';

import { useState } from 'react';
import { useVaultStore, useVaultStoreApi } from '@/stores/vault-store-context';
import { Button } from '@/components/ui/button';
import type { UUIDv7 } from '@/types';

interface CreateBindingDialogProps {
  open: boolean;
  onClose: () => void;
  skillId: UUIDv7;
  bindingName: string;
  bindingScope: string;
  bindingDescription: string;
}

export function CreateBindingDialog({
  open,
  onClose,
  skillId,
  bindingName,
  bindingScope,
  bindingDescription,
}: CreateBindingDialogProps) {
  const secrets = useVaultStore((s) => s.secrets);
  const vaultApi = useVaultStoreApi();

  const [mode, setMode] = useState<'select' | 'create'>(secrets.length > 0 ? 'select' : 'create');
  const [selectedSecretId, setSelectedSecretId] = useState<string>('');
  const [newSecretName, setNewSecretName] = useState(bindingName);
  const [newSecretValue, setNewSecretValue] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      let secretId: UUIDv7;

      if (mode === 'create') {
        if (!newSecretName.trim()) {
          setError('Secret name is required.');
          setSubmitting(false);
          return;
        }
        if (!newSecretValue.trim()) {
          setError('Secret value is required.');
          setSubmitting(false);
          return;
        }
        const created = await vaultApi.getState().addSecret(newSecretName.trim(), newSecretValue);
        secretId = created.id;
      } else {
        if (!selectedSecretId) {
          setError('Please select a secret.');
          setSubmitting(false);
          return;
        }
        secretId = selectedSecretId as UUIDv7;
      }

      await vaultApi.getState().createBinding({
        secretId,
        targetType: 'skill',
        targetId: skillId,
        scope: bindingScope,
        allowedDomains: [],
        allowedTools: [],
      });

      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create binding');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" role="dialog" aria-modal="true">
      <div className="w-full max-w-md rounded-lg bg-background p-6 shadow-lg">
        <h2 className="text-lg font-semibold">Configure Binding</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          <span className="font-medium">{bindingName}</span> [{bindingScope}]
          {bindingDescription && ` — ${bindingDescription}`}
        </p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {secrets.length > 0 && (
            <div className="flex gap-2">
              <Button
                type="button"
                variant={mode === 'select' ? 'default' : 'outline'}
                size="sm"
                onClick={() => setMode('select')}
              >
                Use Existing
              </Button>
              <Button
                type="button"
                variant={mode === 'create' ? 'default' : 'outline'}
                size="sm"
                onClick={() => setMode('create')}
              >
                Create New
              </Button>
            </div>
          )}

          {mode === 'select' && secrets.length > 0 && (
            <div>
              <label htmlFor="secret-select" className="block text-sm font-medium">
                Select Secret
              </label>
              <select
                id="secret-select"
                value={selectedSecretId}
                onChange={(e) => setSelectedSecretId(e.target.value)}
                className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              >
                <option value="">Choose a secret...</option>
                {secrets.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {mode === 'create' && (
            <>
              <div>
                <label htmlFor="secret-name" className="block text-sm font-medium">
                  Secret Name
                </label>
                <input
                  id="secret-name"
                  type="text"
                  value={newSecretName}
                  onChange={(e) => setNewSecretName(e.target.value)}
                  className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="secret-value" className="block text-sm font-medium">
                  Secret Value
                </label>
                <input
                  id="secret-value"
                  type="password"
                  value={newSecretValue}
                  onChange={(e) => setNewSecretValue(e.target.value)}
                  className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  placeholder="Enter the secret value..."
                />
              </div>
            </>
          )}

          {error && <p className="text-sm text-red-600">{error}</p>}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Saving...' : 'Save Binding'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
