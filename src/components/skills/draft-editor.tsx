'use client';

import { useState, useEffect } from 'react';
import { useSkillStore, useSkillStoreApi } from '@/stores/skill-store-context';
import { ManifestEditor } from './manifest-editor';
import { ModuleSourceEditor } from './module-source-editor';
import { ConfigSchemaEditor } from './config-schema-editor';
import type { SkillManifest } from '@/types';

export function DraftEditor() {
  const activeSkillId = useSkillStore((s) => s.activeSkillId);
  const packages = useSkillStore((s) => s.packages);
  const storeApi = useSkillStoreApi();

  const draft = packages.find((p) => p.id === activeSkillId);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  useEffect(() => {
    if (draft) {
      setName(draft.name);
      setDescription(draft.description);
    }
  }, [draft]);

  if (!draft) return null;

  function handleNameBlur() {
    if (name !== draft!.name) {
      storeApi.getState().updateDraft(draft!.id, { name });
    }
  }

  function handleDescriptionBlur() {
    if (description !== draft!.description) {
      storeApi.getState().updateDraft(draft!.id, { description });
    }
  }

  function handleManifestChange(updated: Partial<SkillManifest>) {
    storeApi.getState().updateDraft(draft!.id, { manifest: updated });
  }

  function handleModuleSourceChange(updated: string) {
    storeApi.getState().updateDraft(draft!.id, { moduleSource: updated });
  }

  function handleConfigSchemaChange(updated: Record<string, unknown> | null) {
    storeApi.getState().updateDraft(draft!.id, { configSchema: updated });
  }

  return (
    <div className="flex flex-col gap-6 p-4">
      <div>
        <h2 className="text-lg font-semibold">Edit Draft</h2>
        <p className="text-xs text-muted-foreground">v{draft.version} &middot; {draft.sourceType}</p>
      </div>

      <div className="space-y-3">
        <div>
          <label htmlFor="draft-name" className="block text-sm font-medium">Name</label>
          <input
            id="draft-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={handleNameBlur}
            className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label htmlFor="draft-description" className="block text-sm font-medium">Description</label>
          <textarea
            id="draft-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            onBlur={handleDescriptionBlur}
            className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            rows={2}
          />
        </div>
      </div>

      <details open>
        <summary className="cursor-pointer text-sm font-semibold">Manifest</summary>
        <div className="mt-3">
          <ManifestEditor manifest={draft.manifest} onChange={handleManifestChange} />
        </div>
      </details>

      <details open>
        <summary className="cursor-pointer text-sm font-semibold">Module Source</summary>
        <div className="mt-3">
          <ModuleSourceEditor moduleSource={draft.moduleSource} onChange={handleModuleSourceChange} />
        </div>
      </details>

      <details>
        <summary className="cursor-pointer text-sm font-semibold">Config Schema</summary>
        <div className="mt-3">
          <ConfigSchemaEditor schema={draft.configSchema} onChange={handleConfigSchemaChange} />
        </div>
      </details>
    </div>
  );
}
