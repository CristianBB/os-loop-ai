import type { IsoDateString, UUIDv7, Timestamped } from './common';

/** Runtime status of a skill workspace. */
export type SkillWorkspaceStatus = 'active' | 'paused' | 'archived';

/**
 * A persistent, named, stateful instance associated with a specific skill.
 * Owned by the runtime, not the skill implementation.
 * One skill may have zero, one, or many workspaces.
 */
export interface SkillWorkspace extends Timestamped {
  readonly id: UUIDv7;
  skillId: UUIDv7;
  name: string;
  description: string | null;
  status: SkillWorkspaceStatus;
  metadata: Record<string, unknown>;
  state: Record<string, unknown>;
  currentPhase: string | null;
  currentRole: string | null;
  /** Optimistic concurrency version. Incremented on every write. */
  lockVersion: number;
}

/** Artifact approval/review status within a workspace. */
export type SkillWorkspaceArtifactStatus =
  | 'draft'
  | 'pending_approval'
  | 'approved'
  | 'rejected'
  | 'superseded';

/** A structured artifact produced within a skill workspace. */
export interface SkillWorkspaceArtifact extends Timestamped {
  readonly id: UUIDv7;
  workspaceId: UUIDv7;
  skillId: UUIDv7;
  type: string;
  title: string;
  status: SkillWorkspaceArtifactStatus;
  content: Record<string, unknown>;
  /** Previous version in the artifact chain, or null for the first version. */
  parentArtifactId: UUIDv7 | null;
  /** Incrementing version number within the chain (1-based). */
  version: number;
  /** Which run produced this artifact. */
  createdByRunId: UUIDv7 | null;
  /** Which role produced this artifact. */
  createdByRole: string | null;
}

/**
 * Links a workspace to an approval request.
 * Immutable once created — updatedAt is set equal to createdAt.
 */
export interface SkillWorkspaceApprovalRef extends Timestamped {
  readonly id: UUIDv7;
  workspaceId: UUIDv7;
  approvalId: UUIDv7;
  kind: string;
}
