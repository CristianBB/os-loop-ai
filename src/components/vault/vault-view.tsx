'use client';

import { useState, useEffect } from 'react';
import { useVaultStore } from '@/stores/vault-store-context';
import { SecretList } from './secret-list';
import { AddSecretDialog } from './add-secret-dialog';
import { Loading } from '@/components/primitives/loading';
import { Button } from '@/components/ui/button';

export function VaultView() {
  const secrets = useVaultStore((s) => s.secrets);
  const bindings = useVaultStore((s) => s.bindings);
  const loading = useVaultStore((s) => s.loading);
  const loadSecrets = useVaultStore((s) => s.loadSecrets);
  const loadBindings = useVaultStore((s) => s.loadBindings);

  useEffect(() => {
    void loadSecrets();
    void loadBindings();
  }, [loadSecrets, loadBindings]);
  const error = useVaultStore((s) => s.error);
  const deleteSecret = useVaultStore((s) => s.deleteSecret);
  const updateSecret = useVaultStore((s) => s.updateSecret);
  const decryptSecret = useVaultStore((s) => s.decryptSecret);
  const revokeBinding = useVaultStore((s) => s.revokeBinding);
  const addSecret = useVaultStore((s) => s.addSecret);
  const [showAdd, setShowAdd] = useState(false);

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-border px-6 pt-6 pb-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-lg font-semibold text-foreground">Vault</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Manage encrypted secrets and credential bindings.
            </p>
          </div>
          <Button onClick={() => setShowAdd(true)} size="sm">
            Add Secret
          </Button>
        </div>
      </div>

      {error && (
        <div className="mx-6 mt-4 rounded-lg border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </div>
      )}

      <div className="flex-1 overflow-auto px-6 py-4">
        {loading ? (
          <Loading label="Loading secrets..." />
        ) : secrets.length === 0 ? (
          <div className="flex items-center justify-center py-12 text-sm text-muted-foreground">
            No secrets stored in the vault.
          </div>
        ) : (
          <SecretList
            secrets={secrets}
            bindings={bindings}
            onDelete={deleteSecret}
            onUpdate={updateSecret}
            onDecrypt={decryptSecret}
            onRevokeBinding={revokeBinding}
          />
        )}
      </div>

      {showAdd && (
        <AddSecretDialog
          onAdd={async (name, value) => {
            await addSecret(name, value);
            setShowAdd(false);
          }}
          onCancel={() => setShowAdd(false)}
        />
      )}
    </div>
  );
}
