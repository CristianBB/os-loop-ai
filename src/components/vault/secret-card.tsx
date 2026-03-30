'use client';

import { useState } from 'react';
import type { CredentialBinding, UUIDv7 } from '@/types';
import type { SecretSummary } from '@/stores/vault-store';
import { Button } from '@/components/ui/button';

export function SecretCard({
  secret,
  bindings,
  onDelete,
  onUpdate,
  onDecrypt,
  onRevokeBinding,
}: {
  secret: SecretSummary;
  bindings: CredentialBinding[];
  onDelete: (id: UUIDv7) => Promise<void>;
  onUpdate: (id: UUIDv7, plaintext: string) => Promise<void>;
  onDecrypt: (id: UUIDv7) => Promise<string>;
  onRevokeBinding: (id: UUIDv7) => Promise<void>;
}) {
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editValue, setEditValue] = useState('');
  const [saving, setSaving] = useState(false);
  const [decrypting, setDecrypting] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [revealedValue, setRevealedValue] = useState('');

  const handleDelete = async () => {
    setDeleting(true);
    await onDelete(secret.id);
    setDeleting(false);
    setConfirming(false);
  };

  const handleStartEdit = async () => {
    setDecrypting(true);
    try {
      const plaintext = await onDecrypt(secret.id);
      setEditValue(plaintext);
      setEditing(true);
      setRevealed(false);
      setRevealedValue('');
    } catch {
      setEditValue('');
      setEditing(true);
      setRevealed(false);
      setRevealedValue('');
    } finally {
      setDecrypting(false);
    }
  };

  const handleToggleReveal = async () => {
    if (revealed) {
      setRevealed(false);
      setRevealedValue('');
      return;
    }
    setDecrypting(true);
    try {
      const plaintext = await onDecrypt(secret.id);
      setRevealedValue(plaintext);
      setRevealed(true);
    } finally {
      setDecrypting(false);
    }
  };

  const handleSaveEdit = async () => {
    setSaving(true);
    try {
      await onUpdate(secret.id, editValue);
      setEditing(false);
      setEditValue('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-lg border border-border bg-card p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <KeyIcon className="h-4 w-4 text-muted-foreground shrink-0" />
            <span className="text-sm font-medium text-foreground truncate">
              {secret.name}
            </span>
          </div>
          <div className="text-xs text-muted-foreground mt-1">
            Created {new Date(secret.createdAt).toLocaleString()}
          </div>
        </div>
        <div className="shrink-0 flex items-center gap-1">
          {confirming ? (
            <div className="flex items-center gap-1">
              <Button
                variant="destructive"
                size="sm"
                onClick={handleDelete}
                disabled={deleting}
                className="h-7 text-xs"
              >
                {deleting ? 'Deleting...' : 'Confirm'}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setConfirming(false)}
                className="h-7 text-xs"
              >
                Cancel
              </Button>
            </div>
          ) : (
            <>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleToggleReveal}
                disabled={decrypting || editing}
                className="text-muted-foreground hover:text-foreground h-7 w-7 p-0"
                aria-label={revealed ? 'Hide secret' : 'Reveal secret'}
              >
                {revealed ? <EyeOffIcon className="h-3.5 w-3.5" /> : <EyeIcon className="h-3.5 w-3.5" />}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleStartEdit}
                disabled={decrypting || editing}
                className="text-muted-foreground hover:text-foreground h-7 w-7 p-0"
                aria-label="Edit secret"
              >
                <PencilIcon className="h-3.5 w-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setConfirming(true)}
                className="text-muted-foreground hover:text-destructive h-7 w-7 p-0"
                aria-label="Delete secret"
              >
                <TrashIcon className="h-3.5 w-3.5" />
              </Button>
            </>
          )}
        </div>
      </div>

      {revealed && !editing && (
        <div className="rounded-md border border-input bg-muted/50 px-3 py-2">
          <p className="text-xs font-medium text-muted-foreground mb-1">Value</p>
          <pre className="text-sm text-foreground whitespace-pre-wrap break-all font-mono">{revealedValue}</pre>
        </div>
      )}

      {editing && (
        <div className="space-y-2">
          <label className="text-xs font-medium text-muted-foreground">Value</label>
          <textarea
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring resize-none"
            rows={3}
            value={editValue}
            onChange={(e) => setEditValue(e.target.value)}
            placeholder="Enter secret value..."
          />
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              onClick={handleSaveEdit}
              disabled={saving || !editValue.trim()}
              className="h-7 text-xs"
            >
              {saving ? 'Saving...' : 'Save'}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => { setEditing(false); setEditValue(''); }}
              className="h-7 text-xs"
            >
              Cancel
            </Button>
          </div>
        </div>
      )}

      {bindings.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-medium text-muted-foreground">
            Active bindings ({bindings.length})
          </p>
          {bindings.map((binding) => (
            <div
              key={binding.id}
              className="flex items-center justify-between rounded-md bg-muted/50 px-3 py-2 text-xs"
            >
              <div className="space-y-0.5">
                <div className="text-foreground">
                  <span className="font-medium">{binding.targetType}</span>
                  {' \u2192 '}
                  {binding.targetId}
                </div>
                <div className="text-muted-foreground">
                  scope: {binding.scope}
                  {binding.allowedDomains.length > 0 && (
                    <> &middot; domains: {binding.allowedDomains.join(', ')}</>
                  )}
                </div>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onRevokeBinding(binding.id)}
                className="text-muted-foreground hover:text-destructive h-6 text-xs px-2"
              >
                Revoke
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function KeyIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="m15.5 7.5 2.3 2.3a1 1 0 0 0 1.4 0l2.1-2.1a1 1 0 0 0 0-1.4L19 4" />
      <path d="m21 2-9.6 9.6" />
      <circle cx="7.5" cy="15.5" r="5.5" />
    </svg>
  );
}

function PencilIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z" />
    </svg>
  );
}

function EyeIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function EyeOffIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49" />
      <path d="M14.084 14.158a3 3 0 0 1-4.242-4.242" />
      <path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143" />
      <path d="m2 2 20 20" />
    </svg>
  );
}

function TrashIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M3 6h18" />
      <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
      <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
    </svg>
  );
}
