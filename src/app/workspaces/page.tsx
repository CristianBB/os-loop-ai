'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { getDatabase } from '@/lib/db/database';
import type { SkillWorkspace } from '@/types/skill-workspace';

interface SkillViewInfo {
  definitionId: string;
  hasViews: boolean;
}

const WORKSPACE_STATUS_STYLES: Record<string, string> = {
  active: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200',
  paused: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200',
  archived: 'bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200',
};

export default function WorkspacesPage() {
  const [workspaces, setWorkspaces] = useState<SkillWorkspace[]>([]);
  const [skillInfoMap, setSkillInfoMap] = useState<Map<string, SkillViewInfo>>(new Map());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const db = getDatabase();
        const [wsRecords, defRecords, verRecords] = await Promise.all([
          db.skillWorkspaces.toArray(),
          db.skillDefinitions.toArray(),
          db.skillVersions.toArray(),
        ]);

        const mapped: SkillWorkspace[] = wsRecords.map((r) => ({
          id: r.id,
          skillId: r.skillId,
          name: r.name,
          description: r.description ?? null,
          status: r.status as SkillWorkspace['status'],
          metadata: typeof r.metadata === 'string' ? JSON.parse(r.metadata) : (r.metadata ?? {}),
          state: typeof r.state === 'string' ? JSON.parse(r.state) : (r.state ?? {}),
          currentPhase: r.currentPhase ?? null,
          currentRole: r.currentRole ?? null,
          lockVersion: r.lockVersion ?? 0,
          createdAt: r.createdAt,
          updatedAt: r.updatedAt,
        }));

        // Build skillId → { slug, hasViews } map
        const infoMap = new Map<string, SkillViewInfo>();
        for (const def of defRecords) {
          const latestVer = def.latestVersionId
            ? verRecords.find((v) => v.id === def.latestVersionId)
            : undefined;
          const hasViews =
            (latestVer?.manifest?.views?.length ?? 0) > 0 &&
            latestVer?.uiModuleSource != null;
          infoMap.set(def.id, { definitionId: def.id, hasViews });
        }

        setWorkspaces(mapped);
        setSkillInfoMap(infoMap);
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-sm text-muted-foreground">Loading workspaces...</p>
      </div>
    );
  }

  return (
    <div className="flex-1 p-6 space-y-6 overflow-y-auto">
      <h1 className="text-lg font-semibold">Workspaces</h1>

      {workspaces.length === 0 ? (
        <p className="text-sm text-muted-foreground">No workspaces yet</p>
      ) : (
        <div data-testid="workspace-list" className="space-y-2">
          {workspaces.map((ws) => {
            const info = skillInfoMap.get(ws.skillId);
            const href = info?.hasViews
              ? `/skill/${info.definitionId}/${ws.id}`
              : `/workspaces/${ws.id}`;

            return (
              <Link
                key={ws.id}
                href={href}
                className="flex items-center justify-between rounded-lg border bg-card px-4 py-3 hover:bg-accent transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">{ws.name}</p>
                  {ws.description && (
                    <p className="text-xs text-muted-foreground truncate mt-0.5">{ws.description}</p>
                  )}
                  {ws.currentPhase && (
                    <p className="text-xs text-muted-foreground mt-0.5">Phase: {ws.currentPhase}</p>
                  )}
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${WORKSPACE_STATUS_STYLES[ws.status] ?? ''}`}
                >
                  {ws.status}
                </span>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
