'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useWorkspaceRunStore } from '@/stores/workspace-run-store-context';
import { useSkillStore } from '@/stores/skill-store-context';
import { useWorkspaceSkillResume } from '@/hooks/use-workspace-skill-resume';
import { getDatabase } from '@/lib/db/database';
import { WorkspaceHeader } from '@/components/workspace/workspace-header';
import { WorkspaceRunPanel } from '@/components/workspace/workspace-run-panel';
import { WorkspaceRunControls } from '@/components/workspace/workspace-run-controls';
import { UserInputPanel } from '@/components/workspace/user-input-panel';
import { WorkspaceArtifactList } from '@/components/workspace/workspace-artifact-list';
import { WorkspaceBridgeJobs } from '@/components/workspace/workspace-bridge-jobs';
import { WorkspaceRunHistory } from '@/components/workspace/workspace-run-history';
import type { UUIDv7 } from '@/types';

export default function WorkspaceDetailPage() {
  const params = useParams<{ workspaceId: string }>();
  const workspaceId = params.workspaceId as UUIDv7;
  const router = useRouter();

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

  const [redirecting, setRedirecting] = useState(false);

  useEffect(() => {
    void loadWorkspaceDetail(workspaceId);
  }, [workspaceId, loadWorkspaceDetail]);

  // Redirect to skill view if the workspace's skill provides custom views
  useEffect(() => {
    if (!workspace || redirecting) return;

    async function checkSkillView() {
      try {
        const db = getDatabase();
        const defRecords = await db.skillDefinitions
          .where('id')
          .equals(workspace!.skillId)
          .toArray();
        const def = defRecords[0];
        if (!def || !def.latestVersionId) return;

        const ver = await db.skillVersions.get(def.latestVersionId);
        if (!ver) return;

        const hasViews =
          (ver.manifest?.views?.length ?? 0) > 0 && ver.uiModuleSource != null;
        if (hasViews) {
          setRedirecting(true);
          router.replace(`/skill/${def.id}/${workspaceId}`);
        }
      } catch {
        // If lookup fails, stay on the generic page
      }
    }

    void checkSkillView();
  }, [workspace, workspaceId, router, redirecting]);

  if (loading || redirecting) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-sm text-muted-foreground">Loading workspace...</p>
      </div>
    );
  }

  if (!workspace) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-sm text-muted-foreground">Workspace not found</p>
      </div>
    );
  }

  return (
    <div className="flex-1 p-6 space-y-6 overflow-y-auto">
      <Link href="/workspaces" className="text-xs text-muted-foreground hover:text-foreground">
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
