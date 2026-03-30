'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';

export function AddSecretDialog({
  onAdd,
  onCancel,
}: {
  onAdd: (name: string, value: string) => Promise<void>;
  onCancel: () => void;
}) {
  const [name, setName] = useState('');
  const [value, setValue] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !value.trim()) {
      setError('Name and value are required.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onAdd(name.trim(), value.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add secret');
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="w-full max-w-md rounded-lg border border-border bg-background p-6 shadow-lg">
        <h2 className="text-lg font-semibold text-foreground mb-4">Add Secret</h2>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="secret-name" className="block text-sm font-medium text-foreground mb-1">
              Name
            </label>
            <input
              id="secret-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. my_api_key"
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              autoFocus
            />
          </div>

          <div>
            <label htmlFor="secret-value" className="block text-sm font-medium text-foreground mb-1">
              Value
            </label>
            <input
              id="secret-value"
              type="password"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="Secret value"
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            />
            <p className="mt-1 text-xs text-muted-foreground">
              The value will be encrypted and stored locally.
            </p>
          </div>

          {error && (
            <div className="rounded-md border border-destructive/50 bg-destructive/10 p-2 text-sm text-destructive">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onCancel} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Add Secret'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
