'use client';

import { createContext, useContext, useMemo, useCallback, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useSkillWorkspaceStore } from '@/stores/skill-workspace-store-context';
import { useWorkspaceRunStore } from '@/stores/workspace-run-store-context';
import { useBridgeStore } from '@/stores/bridge-store-context';
import { useSkillStore } from '@/stores/skill-store-context';
import type { SkillUIRuntimeContext } from '@/types/skill-ui-context';
import type { UUIDv7 } from '@/types';

const SkillUIContext = createContext<SkillUIRuntimeContext | null>(null);

export function useSkillUIContext(): SkillUIRuntimeContext {
  const ctx = useContext(SkillUIContext);
  if (!ctx) throw new Error('useSkillUIContext must be used within SkillUIContextProvider');
  return ctx;
}

interface SkillUIContextProviderProps {
  skillId: string;
  skillDefinitionId: string;
  defaultInstanceId: string;
  children: React.ReactNode;
}

export function SkillUIContextProvider({ skillId, skillDefinitionId, defaultInstanceId, children }: SkillUIContextProviderProps) {
  const router = useRouter();

  const workspaces = useSkillWorkspaceStore((s) => s.workspaces);
  const loadWorkspaces = useSkillWorkspaceStore((s) => s.loadWorkspaces);
  const createWorkspace = useSkillWorkspaceStore((s) => s.createWorkspace);

  const workspace = useWorkspaceRunStore((s) => s.workspace);
  const activeRun = useWorkspaceRunStore((s) => s.activeRun);
  const runs = useWorkspaceRunStore((s) => s.runs);
  const inputRequests = useWorkspaceRunStore((s) => s.inputRequests);
  const bridgeJobs = useWorkspaceRunStore((s) => s.bridgeJobs);
  const artifacts = useWorkspaceRunStore((s) => s.artifacts);
  const answerUserInput = useWorkspaceRunStore((s) => s.answerUserInput);
  const cancelUserInput = useWorkspaceRunStore((s) => s.cancelUserInput);
  const pauseRun = useWorkspaceRunStore((s) => s.pauseRun);
  const cancelRun = useWorkspaceRunStore((s) => s.cancelRun);
  const completeRun = useWorkspaceRunStore((s) => s.completeRun);
  const continueRun = useWorkspaceRunStore((s) => s.continueRun);
  const retryRun = useWorkspaceRunStore((s) => s.retryRun);
  const loadWorkspaceDetail = useWorkspaceRunStore((s) => s.loadWorkspaceDetail);

  const bridgeConnected = useBridgeStore((s) => s.activationState === 'connected' && s.sessionState === 'active');

  const skillStoreExecuteAction = useSkillStore((s) => s.executeSkillAction);

  const [actionError, setActionError] = useState<string | null>(null);

  const withErrorCapture = useCallback(<T extends unknown[], R>(
    label: string,
    fn: (...args: T) => Promise<R>,
  ) => {
    return async (...args: T): Promise<R> => {
      setActionError(null);
      try {
        return await fn(...args);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error(`[SkillUIContext] ${label} failed:`, err);
        setActionError(msg);
        throw err;
      }
    };
  }, []);

  const context = useMemo<SkillUIRuntimeContext>(
    () => ({
      skillId,
      workspace,
      workspaces,
      artifacts,
      activeRun,
      runs,
      inputRequests,
      bridgeJobs,
      answerUserInput: async (requestId: string, response: Record<string, unknown>) => {
        await answerUserInput(requestId, response);
        const oldRunId = activeRun?.id;
        if (oldRunId) {
          try { await completeRun(oldRunId); } catch { /* may already be terminal */ }
        }
        const wsId = workspace?.id as UUIDv7 | undefined;
        if (wsId) {
          try {
            await skillStoreExecuteAction(defaultInstanceId, { action: 'resume-after-input', inputResponse: response }, wsId);
          } catch (err) {
            console.error('[SkillUIContext] resume-after-input re-execution failed:', err);
          }
          await loadWorkspaceDetail(wsId);
        }
      },
      cancelUserInput,
      pauseRun: withErrorCapture('pauseRun', pauseRun),
      cancelRun: withErrorCapture('cancelRun', cancelRun),
      continueRun: withErrorCapture('continueRun', async (runId: string) => {
        await continueRun(runId);
        const wsId = workspace?.id as UUIDv7 | undefined;
        const phase = workspace?.currentPhase ?? undefined;
        if (wsId && phase) {
          await skillStoreExecuteAction(defaultInstanceId, { action: 'run-phase', targetPhase: phase }, wsId);
          await loadWorkspaceDetail(wsId);
        }
      }),
      retryRun: withErrorCapture('retryRun', async (runId: string) => {
        await retryRun(runId);
        const wsId = workspace?.id as UUIDv7 | undefined;
        const phase = workspace?.currentPhase ?? undefined;
        if (wsId && phase) {
          await skillStoreExecuteAction(defaultInstanceId, { action: 'run-phase', targetPhase: phase }, wsId);
          await loadWorkspaceDetail(wsId);
        }
      }),
      actionError,
      bridgeConnected,
      loadWorkspaces,
      createWorkspace,
      navigateToWorkspace: (workspaceId: string) => {
        router.push(`/skill/${skillDefinitionId}/${workspaceId}`);
      },
      navigateToList: () => {
        router.push(`/skill/${skillDefinitionId}`);
      },
      executeSkillAction: withErrorCapture('executeSkillAction', async (args: Record<string, unknown>) => {
        const wsId = workspace?.id as UUIDv7 | undefined;
        await skillStoreExecuteAction(defaultInstanceId, args, wsId);
        if (wsId) {
          await loadWorkspaceDetail(wsId);
        }
      }),
    }),
    [
      workspace,
      workspaces,
      artifacts,
      activeRun,
      runs,
      inputRequests,
      bridgeJobs,
      answerUserInput,
      cancelUserInput,
      pauseRun,
      cancelRun,
      completeRun,
      continueRun,
      retryRun,
      skillId,
      actionError,
      bridgeConnected,
      loadWorkspaces,
      createWorkspace,
      skillDefinitionId,
      defaultInstanceId,
      router,
      skillStoreExecuteAction,
      loadWorkspaceDetail,
      withErrorCapture,
    ],
  );

  return <SkillUIContext.Provider value={context}>{children}</SkillUIContext.Provider>;
}
