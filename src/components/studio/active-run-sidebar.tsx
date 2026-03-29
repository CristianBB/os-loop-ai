'use client';

import type { UUIDv7 } from '@/types';
import type { WorkspaceRun, UserInputRequest, BridgeJobRef } from '@/types/workspace-run';
import { WorkspaceRunPanel } from '@/components/workspace/workspace-run-panel';
import { WorkspaceRunControls } from '@/components/workspace/workspace-run-controls';
import { WorkspaceBridgeJobs } from '@/components/workspace/workspace-bridge-jobs';
import { StudioInputPanel } from './studio-input-panel';

interface ActiveRunSidebarProps {
  activeRun: WorkspaceRun | null;
  inputRequests: UserInputRequest[];
  bridgeJobs: BridgeJobRef[];
  onPause: () => void;
  onCancel: () => void;
  onContinue: () => void;
  onRetry: () => void;
  onAnswerInput: (id: UUIDv7, response: Record<string, unknown>) => void;
  onCancelInput: (id: UUIDv7) => void;
}

export function ActiveRunSidebar({
  activeRun,
  inputRequests,
  bridgeJobs,
  onPause,
  onCancel,
  onContinue,
  onRetry,
  onAnswerInput,
  onCancelInput,
}: ActiveRunSidebarProps) {
  if (!activeRun) return null;

  return (
    <div data-testid="active-run-sidebar" className="space-y-4">
      <WorkspaceRunPanel run={activeRun} />

      {activeRun.stepCount != null && activeRun.stepBudget != null && (
        <p className="text-xs text-muted-foreground">
          Steps: {activeRun.stepCount} / {activeRun.stepBudget}
        </p>
      )}

      <WorkspaceRunControls
        run={activeRun}
        onPause={onPause}
        onCancel={onCancel}
        onContinue={onContinue}
        onRetry={onRetry}
      />

      <StudioInputPanel
        requests={inputRequests}
        onAnswer={onAnswerInput}
        onCancel={onCancelInput}
      />

      {activeRun.status === 'waiting_bridge_job' && bridgeJobs.length > 0 && (
        <div data-testid="bridge-job-waiting-indicator" className="rounded-md border border-blue-200 bg-blue-50 p-3 dark:border-blue-800 dark:bg-blue-950">
          <p className="text-xs font-medium text-blue-900 dark:text-blue-100">
            Waiting for bridge job to complete
          </p>
        </div>
      )}

      <WorkspaceBridgeJobs jobs={bridgeJobs} />
    </div>
  );
}
