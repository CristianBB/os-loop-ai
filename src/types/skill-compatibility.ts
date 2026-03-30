import type { SkillInstanceStatus } from './skill-instance';

/**
 * Result of comparing two SkillVersion secret/config declarations
 * to determine if an instance migration is safe.
 */
export interface VersionCompatibilityResult {
  preservedBindings: string[];
  missingRequirements: string[];
  invalidatedBindings: string[];
  requiredUserAction: boolean;
  resultingInstanceStatus: SkillInstanceStatus;
}
