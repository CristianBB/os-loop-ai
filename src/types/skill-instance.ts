import type { IsoDateString, UUIDv7, Timestamped } from './common';

/** Status of a configured skill instance. */
export type SkillInstanceStatus =
  | 'draft'
  | 'configuring'
  | 'ready'
  | 'needs_reconfiguration'
  | 'error'
  | 'disabled'
  | 'archived';

/**
 * Concrete installed/configured instance of a skill family.
 * Multiple instances of the same SkillDefinition are allowed in the same workspace.
 * Unique constraint: (workspaceId, instanceKey).
 */
export interface SkillInstance extends Timestamped {
  readonly id: UUIDv7;
  workspaceId: string;
  skillDefinitionId: UUIDv7;
  selectedVersionId: UUIDv7;
  instanceKey: string;
  displayName: string;
  purpose: string | null;
  status: SkillInstanceStatus;
  isDefault: boolean;
  configValues: Record<string, unknown>;
  lastValidationAt: IsoDateString | null;
  lastUsedAt: IsoDateString | null;
  archivedAt: IsoDateString | null;
  metadata: Record<string, unknown>;
}
