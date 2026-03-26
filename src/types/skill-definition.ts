import type { IsoDateString, UUIDv7, Timestamped } from './common';
import type { SkillSourceType } from './skill';

/** Lifecycle status for a skill definition (family-level). */
export type SkillDefinitionLifecycleStatus = 'draft' | 'ready' | 'deprecated' | 'archived';

/**
 * Stable logical identity of a skill family within a workspace.
 * One SkillDefinition may have many SkillVersions and many SkillInstances.
 * Unique constraint: (workspaceId, slug).
 */
export interface SkillDefinition extends Timestamped {
  readonly id: UUIDv7;
  workspaceId: string;
  slug: string;
  displayName: string;
  description: string;
  sourceType: SkillSourceType;
  lifecycleStatus: SkillDefinitionLifecycleStatus;
  latestVersionId: UUIDv7 | null;
  defaultInstanceId: UUIDv7 | null;
  tags: string[];
  archivedAt: IsoDateString | null;
  metadata: Record<string, unknown>;
}
