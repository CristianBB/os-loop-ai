'use client';

import { useEffect } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { useWorkspaceRunStore } from '@/stores/workspace-run-store-context';
import { useSkillStore } from '@/stores/skill-store-context';
import { useSkillWorkspaceStore } from '@/stores/skill-workspace-store-context';
import { useSkillResolutionById } from '@/components/skill-host/use-skill-resolution';
import { useWorkspaceSkillResume } from '@/hooks/use-workspace-skill-resume';
import { SkillUIContextProvider } from '@/components/skill-host/skill-ui-context-provider';
import { SkillViewHost } from '@/components/skill-host/skill-view-host';
import { WorkspaceHeader } from '@/components/workspace/workspace-header';
import { WorkspaceRunPanel } from '@/components/workspace/workspace-run-panel';
import { WorkspaceRunControls } from '@/components/workspace/workspace-run-controls';
import { UserInputPanel } from '@/components/workspace/user-input-panel';
import { WorkspaceArtifactList } from '@/components/workspace/workspace-artifact-list';
import { WorkspaceBridgeJobs } from '@/components/workspace/workspace-bridge-jobs';
import { WorkspaceRunHistory } from '@/components/workspace/workspace-run-history';
import type { UUIDv7 } from '@/types';

export default function SkillWorkspaceDetailPage() {
  const params = useParams<{ skillId: string; workspaceId: string }>();
  const { skillId, workspaceId: wsId } = params;
  const workspaceId = wsId as UUIDv7;

  const { skill, loading: resolving } = useSkillResolutionById(skillId);

  const loadWorkspaces = useSkillWorkspaceStore((s) => s.loadWorkspaces);

  const workspace = useWorkspaceRunStore((s) => s.workspace);
  const activeRun = useWorkspaceRunStore((s) => s.activeRun);
  const runs = useWorkspaceRunStore((s) => s.runs);
  const inputRequests = useWorkspaceRunStore((s) => s.inputRequests);
  const bridgeJobs = useWorkspaceRunStore((s) => s.bridgeJobs);
  const artifacts = useWorkspaceRunStore((s) => s.artifacts);
  const loading = useWorkspaceRunStore((s) => s.loading);
  const loadWorkspaceDetail = useWorkspaceRunStore((s) => s.loadWorkspaceDetail);
  const storeAnswerUserInput = useWorkspaceRunStore((s) => s.answerUserInput);
  const cancelUserInput = useWorkspaceRunStore((s) => s.cancelUserInput);
  const pauseRun = useWorkspaceRunStore((s) => s.pauseRun);
  const cancelRun = useWorkspaceRunStore((s) => s.cancelRun);
  const storeContinueRun = useWorkspaceRunStore((s) => s.continueRun);
  const completeRun = useWorkspaceRunStore((s) => s.completeRun);
  const retryRun = useWorkspaceRunStore((s) => s.retryRun);
  const executeSkillAction = useSkillStore((s) => s.executeSkillAction);

  const { answerUserInput, continueRun } = useWorkspaceSkillResume({
    workspace,
    activeRun,
    answerUserInput: storeAnswerUserInput,
    completeRun,
    continueRun: storeContinueRun,
    loadWorkspaceDetail,
    executeSkillAction,
  });

  useEffect(() => {
    void loadWorkspaceDetail(workspaceId);
  }, [workspaceId, loadWorkspaceDetail]);

  // Load all workspaces for the skill so skill UI views have context.workspaces populated
  useEffect(() => {
    if (skill) {
      void loadWorkspaces(skill.definition.id);
    }
  }, [skill, loadWorkspaces]);

  if (resolving || loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-sm text-muted-foreground">Loading workspace...</p>
      </div>
    );
  }

  // If the skill provides its own workspace-detail view, use it
  if (skill) {
    const { version } = skill;
    const hasDetailView =
      version.manifest.views.some((v) => v.viewId === 'workspace-detail') &&
      version.uiModuleSource;

    if (hasDetailView) {
      return (
        <SkillUIContextProvider
          skillId={skill.definition.id}
          skillDefinitionId={skill.definition.id}
          defaultInstanceId={skill.definition.defaultInstanceId ?? skill.definition.id}
        >
          <SkillViewHost
            uiModuleSource={version.uiModuleSource}
            views={version.manifest.views}
            viewId="workspace-detail"
            cacheKey={`${skill.definition.id}:${version.version}`}
            workspaceId={workspaceId}
          />
        </SkillUIContextProvider>
      );
    }
  }

  // Fallback: generic workspace detail
  if (!workspace) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-sm text-muted-foreground">Workspace not found</p>
      </div>
    );
  }

  return (
    <div className="flex-1 p-6 space-y-6 overflow-y-auto">
      <Link
        href={`/skill/${skillId}`}
        className="text-xs text-muted-foreground hover:text-foreground"
      >
        &larr; All Workspaces
      </Link>

      <WorkspaceHeader workspace={workspace} activeRun={activeRun} />

      {activeRun && (
        <>
          <WorkspaceRunPanel run={activeRun} />
          <WorkspaceRunControls
            run={activeRun}
            onPause={() => pauseRun(activeRun.id)}
            onCancel={() => cancelRun(activeRun.id)}
            onContinue={() => continueRun(activeRun.id)}
            onRetry={() => retryRun(activeRun.id)}
          />
        </>
      )}

      <UserInputPanel
        requests={inputRequests}
        onAnswer={answerUserInput}
        onCancel={cancelUserInput}
      />

      <WorkspaceArtifactList artifacts={artifacts} />
      <WorkspaceBridgeJobs jobs={bridgeJobs} />
      <WorkspaceRunHistory runs={runs} />
    </div>
  );
}
