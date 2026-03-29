'use client';

import { useEffect } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { useWorkspaceRunStore } from '@/stores/workspace-run-store-context';
import { useStudioState, useActiveProject } from '@/hooks/use-studio-state';
import { useBridgeStore } from '@/stores/bridge-store-context';
import { StudioHeader } from '@/components/studio/studio-header';
import { PhaseTimeline } from '@/components/studio/phase-timeline';
import { StudioArtifactPanel } from '@/components/studio/studio-artifact-panel';
import { ActiveRunSidebar } from '@/components/studio/active-run-sidebar';
import { ProjectSelector } from '@/components/studio/project-selector';
import { BridgeRequiredBanner } from '@/components/studio/bridge-required-banner';
import { BootstrapProgressPanel } from '@/components/studio/bootstrap-progress-panel';
import { RoadmapPhaseProgress } from '@/components/studio/roadmap-phase-progress';
import { RedirectionControls } from '@/components/studio/redirection-controls';
import { WorkspaceRunHistory } from '@/components/workspace/workspace-run-history';
import type { UUIDv7 } from '@/types';
import type { PhaseId, UserRedirectionAction } from '@/types/studio';

export default function StudioDetailPage() {
  const params = useParams<{ workspaceId: string }>();
  const workspaceId = params.workspaceId as UUIDv7;

  const workspace = useWorkspaceRunStore((s) => s.workspace);
  const activeRun = useWorkspaceRunStore((s) => s.activeRun);
  const runs = useWorkspaceRunStore((s) => s.runs);
  const inputRequests = useWorkspaceRunStore((s) => s.inputRequests);
  const bridgeJobs = useWorkspaceRunStore((s) => s.bridgeJobs);
  const artifacts = useWorkspaceRunStore((s) => s.artifacts);
  const loading = useWorkspaceRunStore((s) => s.loading);
  const loadWorkspaceDetail = useWorkspaceRunStore((s) => s.loadWorkspaceDetail);
  const answerUserInput = useWorkspaceRunStore((s) => s.answerUserInput);
  const cancelUserInput = useWorkspaceRunStore((s) => s.cancelUserInput);
  const pauseRun = useWorkspaceRunStore((s) => s.pauseRun);
  const cancelRun = useWorkspaceRunStore((s) => s.cancelRun);
  const continueRun = useWorkspaceRunStore((s) => s.continueRun);
  const retryRun = useWorkspaceRunStore((s) => s.retryRun);

  const bridgeStatus = useBridgeStore((s) => s.bridgeStatus);

  const studioState = useStudioState(workspace);
  const activeProject = useActiveProject(studioState);

  useEffect(() => {
    void loadWorkspaceDetail(workspaceId);
  }, [workspaceId, loadWorkspaceDetail]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-sm text-muted-foreground">Loading studio...</p>
      </div>
    );
  }

  if (!workspace || !studioState) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-sm text-muted-foreground">Studio not found</p>
      </div>
    );
  }

  return (
    <div className="flex-1 p-6 space-y-6 overflow-y-auto">
      <Link href="/studio" className="text-xs text-muted-foreground hover:text-foreground">
        &larr; All Studios
      </Link>

      <StudioHeader
        workspace={workspace}
        studioState={studioState}
        activeProject={activeProject}
        activeRun={activeRun}
      />

      {studioState.projects.length > 1 && (
        <ProjectSelector
          projects={studioState.projects}
          activeProjectId={studioState.activeProjectId}
          onSelect={() => {
            // Project switching requires triggering a skill run with switch-project action.
            // This is handled via the runtime, not by direct state mutation.
          }}
        />
      )}

      <BridgeRequiredBanner
        currentPhase={activeProject?.currentPhase ?? null}
        bridgeConnected={bridgeStatus === 'connected'}
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main content: Phase Timeline + Artifacts */}
        <div className="lg:col-span-2 space-y-6">
          {activeProject && (
            <>
              <PhaseTimeline
                project={activeProject}
                activePhase={(workspace.currentPhase as PhaseId) ?? activeProject.currentPhase}
              />

              {activeProject.currentPhase === 'implementation-phase' &&
                activeProject.implementationStatus?.roadmapPhaseRecords &&
                activeProject.implementationStatus.roadmapPhaseRecords.length > 0 && (
                  <RoadmapPhaseProgress
                    records={activeProject.implementationStatus.roadmapPhaseRecords}
                    activeIndex={activeProject.implementationStatus.activeRoadmapPhaseIndex}
                  />
                )}

              {activeProject.roadmapVersions.length > 1 && (
                <p className="text-xs text-muted-foreground">
                  Roadmap v{activeProject.roadmapVersions[activeProject.roadmapVersions.length - 1].version}
                  {' '}({activeProject.roadmapVersions.length} versions)
                </p>
              )}

              <RedirectionControls
                hasApprovedRoadmap={activeProject.validationHistory.some(
                  (v) => v.phase === 'roadmap-definition' && v.decision === 'approve',
                )}
                isImplementing={activeProject.currentPhase === 'implementation-phase'}
                isPaused={workspace.status === 'paused'}
                onRedirect={(_action: UserRedirectionAction) => {
                  // Redirection triggers a skill run with redirect action.
                  // Wired via the runtime skill execution, not direct state mutation.
                }}
              />

              <StudioArtifactPanel artifacts={artifacts} project={activeProject} />
            </>
          )}
        </div>

        {/* Sidebar: Active Run + Controls + Bootstrap */}
        <div className="space-y-6">
          {activeProject && activeProject.codeProjects.length > 0 && (
            <BootstrapProgressPanel
              codeProjects={activeProject.codeProjects}
              bridgeJobs={bridgeJobs}
            />
          )}

          {activeRun && (
            <ActiveRunSidebar
              activeRun={activeRun}
              inputRequests={inputRequests}
              bridgeJobs={bridgeJobs}
              onPause={() => pauseRun(activeRun.id)}
              onCancel={() => cancelRun(activeRun.id)}
              onContinue={() => continueRun(activeRun.id)}
              onRetry={() => retryRun(activeRun.id)}
              onAnswerInput={answerUserInput}
              onCancelInput={cancelUserInput}
            />
          )}
        </div>
      </div>

      <WorkspaceRunHistory runs={runs} />
    </div>
  );
}
