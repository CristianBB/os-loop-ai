'use client';

import { useEffect, useState, useCallback } from 'react';
import { getDatabase } from '@/lib/db/database';
import type { SkillWorkspace } from '@/types/skill-workspace';
import type { WorkspaceRun } from '@/types/workspace-run';
import type { UUIDv7 } from '@/types';

interface UseWorkspaceSkillResumeOpts {
  workspace: SkillWorkspace | null;
  activeRun: WorkspaceRun | null;
  answerUserInput: (requestId: UUIDv7, response: Record<string, unknown>) => Promise<void>;
  completeRun: (runId: UUIDv7) => Promise<void>;
  continueRun: (runId: UUIDv7) => Promise<void>;
  loadWorkspaceDetail: (workspaceId: UUIDv7) => Promise<void>;
  executeSkillAction: (instanceId: string, args: Record<string, unknown>, workspaceId?: UUIDv7) => Promise<void>;
}

/**
 * Wraps answerUserInput and continueRun with skill re-execution.
 *
 * The workspace-run-store only transitions DB state but does not re-execute
 * the skill module after the user answers input or after a paused run is
 * continued. This hook adds the re-execution step, mirroring the pattern
 * in skill-ui-context-provider.tsx.
 */
export function useWorkspaceSkillResume(opts: UseWorkspaceSkillResumeOpts) {
  const {
    workspace,
    activeRun,
    answerUserInput: storeAnswerUserInput,
    completeRun,
    continueRun: storeContinueRun,
    loadWorkspaceDetail,
    executeSkillAction,
  } = opts;

  const [instanceId, setInstanceId] = useState<string | null>(null);

  // Resolve the default skill instance ID from the DB
  useEffect(() => {
    if (!workspace) {
      setInstanceId(null);
      return;
    }

    let cancelled = false;
    getDatabase()
      .skillDefinitions.get(workspace.skillId)
      .then((def) => {
        if (!cancelled && def) {
          setInstanceId(def.defaultInstanceId ?? def.id);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [workspace?.skillId]); // eslint-disable-line react-hooks/exhaustive-deps

  const answerUserInput = useCallback(
    async (requestId: UUIDv7, response: Record<string, unknown>) => {
      await storeAnswerUserInput(requestId, response);

      const runId = activeRun?.id;
      if (runId) {
        try { await completeRun(runId); } catch { /* may already be terminal */ }
      }

      const wsId = workspace?.id;
      if (wsId && instanceId) {
        try {
          await executeSkillAction(instanceId, { action: 'resume-after-input', inputResponse: response }, wsId);
        } catch { /* skill may complete, pause again, or fail */ }
        await loadWorkspaceDetail(wsId);
      }
    },
    [storeAnswerUserInput, completeRun, executeSkillAction, loadWorkspaceDetail, activeRun?.id, workspace?.id, instanceId],
  );

  const continueRun = useCallback(
    async (runId: UUIDv7) => {
      await storeContinueRun(runId);

      const wsId = workspace?.id;
      if (wsId && instanceId) {
        try {
          await executeSkillAction(instanceId, { action: 'resume' }, wsId);
        } catch { /* skill may complete, pause again, or fail */ }
        await loadWorkspaceDetail(wsId);
      }
    },
    [storeContinueRun, executeSkillAction, loadWorkspaceDetail, workspace?.id, instanceId],
  );

  return { answerUserInput, continueRun };
}
