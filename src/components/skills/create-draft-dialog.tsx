'use client';

import { useState } from 'react';
import { useSkillStoreApi } from '@/stores/skill-store-context';
import { Button } from '@/components/ui/button';

export function CreateDraftDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const storeApi = useSkillStoreApi();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (!name.trim()) {
      setError('Name is required');
      return;
    }

    await storeApi.getState().createDraft({
      name: name.trim(),
      description: description.trim(),
      moduleSource: '// Skill module\nexport async function execute(ctx: Record<string, unknown>) {\n  return null;\n}\n',
      authorship: { origin: 'user' },
      author: 'local-user',
    });

    setName('');
    setDescription('');
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" role="dialog" aria-modal="true">
      <div className="w-full max-w-md rounded-lg bg-background p-6 shadow-lg">
        <h2 className="text-lg font-semibold">Create New Skill</h2>
        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label htmlFor="skill-name" className="block text-sm font-medium">
              Name
            </label>
            <input
              id="skill-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              placeholder="my-skill"
            />
          </div>
          <div>
            <label htmlFor="skill-description" className="block text-sm font-medium">
              Description
            </label>
            <textarea
              id="skill-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              placeholder="What does this skill do?"
              rows={3}
            />
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit">Create</Button>
          </div>
        </form>
      </div>
    </div>
  );
}
