'use client';

import { useEffect } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { useSkillWorkspaceStore } from '@/stores/skill-workspace-store-context';
import { useSkillResolutionById } from '@/components/skill-host/use-skill-resolution';
import { SkillUIContextProvider } from '@/components/skill-host/skill-ui-context-provider';
import { SkillViewHost } from '@/components/skill-host/skill-view-host';

export default function SkillWorkspaceListPage() {
  const params = useParams<{ skillId: string }>();
  const skillId = params.skillId;
  const { skill, loading: resolving, error: resolveError } = useSkillResolutionById(skillId);

  const workspaces = useSkillWorkspaceStore((s) => s.workspaces);
  const loading = useSkillWorkspaceStore((s) => s.loading);
  const loadWorkspaces = useSkillWorkspaceStore((s) => s.loadWorkspaces);

  useEffect(() => {
    if (skill) {
      void loadWorkspaces(skill.definition.id);
    }
  }, [skill, loadWorkspaces]);

  if (resolving) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-sm text-muted-foreground">Loading skill...</p>
      </div>
    );
  }

  if (resolveError || !skill) {
    return (
      <div className="flex-1 p-6">
        <h1 className="text-lg font-semibold mb-4">Skill not found</h1>
        <p className="text-sm text-muted-foreground">{resolveError ?? 'Skill not found.'}</p>
        <Link href="/skills" className="mt-2 inline-block text-sm text-primary hover:underline">
          Go to Skills
        </Link>
      </div>
    );
  }

  const { version } = skill;
  const hasSkillViews =
    version.manifest.views.length > 0 && version.uiModuleSource;
  const hasListView = version.manifest.views.some((v) => v.viewId === 'workspace-list');

  // If the skill provides its own workspace-list view, use it
  if (hasSkillViews && hasListView) {
    return (
      <SkillUIContextProvider
        skillId={skill.definition.id}
        skillDefinitionId={skill.definition.id}
        defaultInstanceId={skill.definition.defaultInstanceId ?? skill.definition.id}
      >
        <SkillViewHost
          uiModuleSource={version.uiModuleSource}
          views={version.manifest.views}
          viewId="workspace-list"
          cacheKey={`${skill.definition.id}:${version.version}`}
        />
      </SkillUIContextProvider>
    );
  }

  // Fallback: generic workspace list
  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-sm text-muted-foreground">Loading workspaces...</p>
      </div>
    );
  }

  return (
    <div className="flex-1 p-6 space-y-6 overflow-y-auto">
      <h1 className="text-lg font-semibold">{skill.definition.displayName}</h1>

      {workspaces.length === 0 ? (
        <p className="text-sm text-muted-foreground">No workspaces yet.</p>
      ) : (
        <div data-testid="workspace-list" className="space-y-2">
          {workspaces.map((ws) => (
            <Link
              key={ws.id}
              href={`/skill/${skillId}/${ws.id}`}
              className="flex items-center justify-between rounded-lg border bg-card px-4 py-3 hover:bg-accent transition-colors"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium truncate">{ws.name}</p>
                {ws.description && (
                  <p className="text-xs text-muted-foreground truncate mt-0.5">
                    {ws.description}
                  </p>
                )}
              </div>
              <span className="rounded-full px-2.5 py-0.5 text-xs font-medium bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200">
                {ws.status}
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
