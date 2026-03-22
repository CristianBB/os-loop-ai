'use client';

import { useState } from 'react';
import { useSkillStoreApi } from '@/stores/skill-store-context';
import { Button } from '@/components/ui/button';

export function ImportDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const storeApi = useSkillStoreApi();
  const [json, setJson] = useState('');
  const [error, setError] = useState('');

  if (!open) return null;

  async function handleImport(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await storeApi.getState().importSkill(json);
      setJson('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid skill package');
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" role="dialog" aria-modal="true">
      <div className="w-full max-w-lg rounded-lg bg-background p-6 shadow-lg">
        <h2 className="text-lg font-semibold">Import Skill</h2>
        <form onSubmit={handleImport} className="mt-4 space-y-4">
          <div>
            <label htmlFor="import-json" className="block text-sm font-medium">
              Paste Skill JSON
            </label>
            <textarea
              id="import-json"
              value={json}
              onChange={(e) => setJson(e.target.value)}
              className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-xs"
              rows={10}
              placeholder="Paste exported skill JSON here..."
            />
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
            <Button type="submit">Import</Button>
          </div>
        </form>
      </div>
    </div>
  );
}
