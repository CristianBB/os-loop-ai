'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { getDatabase } from '@/lib/db/database';
import { useSkillWorkspaceStore } from '@/stores/skill-workspace-store-context';
import { StudioWorkspaceCard } from '@/components/studio/studio-workspace-card';
import { CreateStudioDialog } from '@/components/studio/create-studio-dialog';
import type { UUIDv7 } from '@/types';

const STUDIO_SLUG = 'startup-product-studio';
const STUDIO_WORKSPACE_ID = 'default';

export default function StudioListPage() {
  const [skillId, setSkillId] = useState<string | null>(null);
  const [skillNotFound, setSkillNotFound] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);

  const workspaces = useSkillWorkspaceStore((s) => s.workspaces);
  const loading = useSkillWorkspaceStore((s) => s.loading);
  const loadWorkspaces = useSkillWorkspaceStore((s) => s.loadWorkspaces);
  const createWorkspace = useSkillWorkspaceStore((s) => s.createWorkspace);

  // Look up the skill ID by slug on mount
  useEffect(() => {
    async function resolveSkill() {
      const db = getDatabase();
      const record = await db.skillDefinitions
        .where('[workspaceId+slug]')
        .equals([STUDIO_WORKSPACE_ID, STUDIO_SLUG])
        .first();
      if (record) {
        setSkillId(record.id);
      } else {
        setSkillNotFound(true);
      }
    }
    void resolveSkill();
  }, []);

  // Load workspaces once we have the skill ID
  useEffect(() => {
    if (skillId) {
      void loadWorkspaces(skillId);
    }
  }, [skillId, loadWorkspaces]);

  const handleCreate = useCallback(
    async (params: Parameters<typeof createWorkspace>[0]) => {
      const ws = await createWorkspace(params);
      return ws;
    },
    [createWorkspace],
  );

  if (skillNotFound) {
    return (
      <div className="flex-1 p-6">
        <h1 className="text-lg font-semibold mb-4">Product Studio</h1>
        <p className="text-sm text-muted-foreground">
          The <span className="font-medium">startup-product-studio</span> skill is not installed.
          Install it from the Skills page to get started.
        </p>
        <Link href="/skills" className="mt-2 inline-block text-sm text-primary hover:underline">
          Go to Skills
        </Link>
      </div>
    );
  }

  if (loading || !skillId) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-sm text-muted-foreground">Loading studios...</p>
      </div>
    );
  }

  return (
    <div className="flex-1 p-6 space-y-6 overflow-y-auto">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold">Product Studio</h1>
        <button
          data-testid="new-studio-btn"
          onClick={() => setDialogOpen(true)}
          className="rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90 transition-colors"
        >
          New Studio
        </button>
      </div>

      {workspaces.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No product studios yet. Create one to get started.
        </p>
      ) : (
        <div data-testid="studio-list" className="space-y-2">
          {workspaces.map((ws) => (
            <Link key={ws.id} href={`/studio/${ws.id}`}>
              <StudioWorkspaceCard workspace={ws} />
            </Link>
          ))}
        </div>
      )}

      <CreateStudioDialog
        skillId={skillId}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        onCreateWorkspace={handleCreate}
      />
    </div>
  );
}
