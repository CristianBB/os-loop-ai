/**
 * Persistence record types for SkillWorkspace entities in IndexedDB / Dexie.
 * Mirror domain model types from @/types/skill-workspace.
 */

import type { IsoDateString, UUIDv7 } from '@/types/common';

// SkillWorkspaceRecord — mirrors SkillWorkspace
export interface SkillWorkspaceRecord {
  readonly id: UUIDv7;
  skillId: UUIDv7;
  name: string;
  description: string | null;
  status: 'active' | 'paused' | 'archived';
  metadata: Record<string, unknown>;
  state: Record<string, unknown>;
  currentPhase: string | null;
  currentRole: string | null;
  lockVersion: number;
  readonly createdAt: IsoDateString;
  readonly updatedAt: IsoDateString;
}

// SkillWorkspaceArtifactRecord — mirrors SkillWorkspaceArtifact
export interface SkillWorkspaceArtifactRecord {
  readonly id: UUIDv7;
  workspaceId: UUIDv7;
  skillId: UUIDv7;
  type: string;
  title: string;
  status: 'draft' | 'pending_approval' | 'approved' | 'rejected' | 'superseded';
  content: Record<string, unknown>;
  parentArtifactId: UUIDv7 | null;
  version: number;
  createdByRunId: UUIDv7 | null;
  createdByRole: string | null;
  readonly createdAt: IsoDateString;
  readonly updatedAt: IsoDateString;
}

// SkillWorkspaceApprovalRefRecord — mirrors SkillWorkspaceApprovalRef
export interface SkillWorkspaceApprovalRefRecord {
  readonly id: UUIDv7;
  workspaceId: UUIDv7;
  approvalId: UUIDv7;
  kind: string;
  readonly createdAt: IsoDateString;
  readonly updatedAt: IsoDateString;
}
