import type { UUIDv7 } from './common';
import type { SkillWorkspace, SkillWorkspaceArtifact } from './skill-workspace';
import type { WorkspaceRun, UserInputRequest, BridgeJobRef } from './workspace-run';
import type { CreateWorkspaceParams } from './skill-workspace-operations';

/**
 * Runtime context provided by Seoul to skill UI components.
 * This is the ONLY interface between the host app and skill-provided UI.
 * Skill UI components must never import app stores or internal modules directly.
 */
export interface SkillUIRuntimeContext {
  // --- Skill identity ---
  skillId: string;

  // --- Workspace data ---
  workspace: SkillWorkspace | null;
  workspaces: SkillWorkspace[];
  artifacts: SkillWorkspaceArtifact[];

  // --- Run data ---
  activeRun: WorkspaceRun | null;
  runs: WorkspaceRun[];
  inputRequests: UserInputRequest[];
  bridgeJobs: BridgeJobRef[];

  // --- Run actions ---
  answerUserInput: (requestId: UUIDv7, response: Record<string, unknown>) => Promise<void>;
  cancelUserInput: (requestId: UUIDv7) => Promise<void>;
  pauseRun: (runId: UUIDv7) => Promise<void>;
  cancelRun: (runId: UUIDv7) => Promise<void>;
  continueRun: (runId: UUIDv7) => Promise<void>;
  retryRun: (runId: UUIDv7) => Promise<void>;

  /** Last error from a run action (retry, pause, cancel, etc.). Null when no error. */
  actionError: string | null;

  // --- Skill action execution ---
  /** Execute a skill action directly (e.g. redirect, run-phase). Invokes the skill's module with the given args bound to the current workspace. */
  executeSkillAction: (args: Record<string, unknown>) => Promise<void>;

  // --- Bridge ---
  bridgeConnected: boolean;

  // --- Workspace management ---
  loadWorkspaces: (skillId: string) => Promise<void>;
  createWorkspace: (params: CreateWorkspaceParams) => Promise<SkillWorkspace>;

  // --- Navigation ---
  navigateToWorkspace: (workspaceId: string) => void;
  navigateToList: () => void;
}

/**
 * Props passed to a skill view entry component.
 * The skill declares these views in its manifest's `views` array.
 */
export interface SkillViewProps {
  context: SkillUIRuntimeContext;
  workspaceId?: string;
}
