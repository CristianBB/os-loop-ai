'use client';

import { createContext, useContext, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useSkillWorkspaceStore } from '@/stores/skill-workspace-store-context';
import { useWorkspaceRunStore } from '@/stores/workspace-run-store-context';
import { useBridgeStore } from '@/stores/bridge-store-context';
import type { SkillUIRuntimeContext } from '@/types/skill-ui-context';

const SkillUIContext = createContext<SkillUIRuntimeContext | null>(null);

export function useSkillUIContext(): SkillUIRuntimeContext {
  const ctx = useContext(SkillUIContext);
  if (!ctx) throw new Error('useSkillUIContext must be used within SkillUIContextProvider');
  return ctx;
}

interface SkillUIContextProviderProps {
  skillId: string;
  skillSlug: string;
  children: React.ReactNode;
}

export function SkillUIContextProvider({ skillId, skillSlug, children }: SkillUIContextProviderProps) {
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
  const continueRun = useWorkspaceRunStore((s) => s.continueRun);
  const retryRun = useWorkspaceRunStore((s) => s.retryRun);

  const bridgeConnected = useBridgeStore((s) => s.activationState === 'connected' && s.sessionState === 'active');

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
      answerUserInput,
      cancelUserInput,
      pauseRun,
      cancelRun,
      continueRun,
      retryRun,
      bridgeConnected,
      loadWorkspaces,
      createWorkspace,
      navigateToWorkspace: (workspaceId: string) => {
        router.push(`/skill/${skillSlug}/${workspaceId}`);
      },
      navigateToList: () => {
        router.push(`/skill/${skillSlug}`);
      },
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
      continueRun,
      retryRun,
      skillId,
      bridgeConnected,
      loadWorkspaces,
      createWorkspace,
      skillSlug,
      router,
    ],
  );

  return <SkillUIContext.Provider value={context}>{children}</SkillUIContext.Provider>;
}
