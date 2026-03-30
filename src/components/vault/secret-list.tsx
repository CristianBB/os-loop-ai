'use client';

import type { CredentialBinding, UUIDv7 } from '@/types';
import type { SecretSummary } from '@/stores/vault-store';
import { SecretCard } from './secret-card';

export function SecretList({
  secrets,
  bindings,
  onDelete,
  onUpdate,
  onDecrypt,
  onRevokeBinding,
}: {
  secrets: SecretSummary[];
  bindings: CredentialBinding[];
  onDelete: (id: UUIDv7) => Promise<void>;
  onUpdate: (id: UUIDv7, plaintext: string) => Promise<void>;
  onDecrypt: (id: UUIDv7) => Promise<string>;
  onRevokeBinding: (id: UUIDv7) => Promise<void>;
}) {
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        {secrets.length} {secrets.length === 1 ? 'secret' : 'secrets'}
      </p>
      {secrets.map((secret) => {
        const secretBindings = bindings.filter(
          (b) => b.secretId === secret.id && b.revokedAt === null,
        );
        return (
          <SecretCard
            key={secret.id}
            secret={secret}
            bindings={secretBindings}
            onDelete={onDelete}
            onUpdate={onUpdate}
            onDecrypt={onDecrypt}
            onRevokeBinding={onRevokeBinding}
          />
        );
      })}
    </div>
  );
}
