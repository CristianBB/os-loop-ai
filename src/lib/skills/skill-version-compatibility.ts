import type { SecretRequirementDefinition } from '@/types/secret-binding';
import type { SkillConfigSchema } from '@/types/skill-config-schema';
import type { VersionCompatibilityResult } from '@/types/skill-compatibility';
import type { SkillInstanceStatus } from '@/types/skill-instance';

/**
 * Compares two version's secret/config declarations to determine
 * if switching an instance from oldVersion to newVersion is safe.
 */
export function checkVersionCompatibility(
  oldRequirements: SecretRequirementDefinition[],
  newRequirements: SecretRequirementDefinition[],
  oldConfigSchema: SkillConfigSchema | null,
  newConfigSchema: SkillConfigSchema | null,
  existingBindingKeys: string[],
): VersionCompatibilityResult {
  const oldReqKeys = new Set(oldRequirements.map((r) => r.key));
  const newReqKeys = new Set(newRequirements.map((r) => r.key));
  const existingKeys = new Set(existingBindingKeys);

  const preservedBindings: string[] = [];
  const missingRequirements: string[] = [];
  const invalidatedBindings: string[] = [];

  // Check which new requirements are covered by existing bindings
  for (const req of newRequirements) {
    if (existingKeys.has(req.key)) {
      // Key exists in current bindings — check compatibility
      const oldReq = oldRequirements.find((r) => r.key === req.key);
      if (oldReq && oldReq.secretKind === req.secretKind) {
        preservedBindings.push(req.key);
      } else if (oldReq) {
        // Same key but different kind — incompatible
        invalidatedBindings.push(req.key);
      } else {
        // Key exists as a binding but wasn't in old requirements (unlikely but safe)
        preservedBindings.push(req.key);
      }
    } else if (req.required) {
      missingRequirements.push(req.key);
    }
  }

  // Check for old bindings that are no longer needed
  for (const key of existingBindingKeys) {
    if (!newReqKeys.has(key) && !preservedBindings.includes(key) && !invalidatedBindings.includes(key)) {
      // Old binding no longer needed — just dropped, not invalid
    }
  }

  // Check config schema compatibility
  const configIncompatible = hasIncompatibleConfigChanges(oldConfigSchema, newConfigSchema);
  if (configIncompatible) {
    missingRequirements.push('__config_schema_changed__');
  }

  const requiredUserAction = missingRequirements.length > 0 || invalidatedBindings.length > 0;
  let resultingInstanceStatus: SkillInstanceStatus;

  if (requiredUserAction) {
    resultingInstanceStatus = 'needs_reconfiguration';
  } else {
    resultingInstanceStatus = 'ready';
  }

  return {
    preservedBindings,
    missingRequirements,
    invalidatedBindings,
    requiredUserAction,
    resultingInstanceStatus,
  };
}

/**
 * Compute a compatibility hash from sorted requirement keys and kinds.
 */
export function computeCompatibilityHash(requirements: SecretRequirementDefinition[]): string {
  if (requirements.length === 0) return 'empty';
  const entries = requirements
    .map((r) => `${r.key}:${r.secretKind}:${r.required}`)
    .sort();
  return entries.join('|');
}

function hasIncompatibleConfigChanges(
  oldSchema: SkillConfigSchema | null,
  newSchema: SkillConfigSchema | null,
): boolean {
  if (!oldSchema && !newSchema) return false;
  if (!oldSchema && newSchema) {
    // New config schema introduced — check if it has required fields
    const required = (newSchema as { required?: string[] }).required ?? [];
    return required.length > 0;
  }
  if (oldSchema && !newSchema) return false;

  // Both exist — check if new schema added required fields not in old schema
  const oldRequired = new Set((oldSchema as { required?: string[] }).required ?? []);
  const newRequired = (newSchema as { required?: string[] }).required ?? [];
  for (const key of newRequired) {
    if (!oldRequired.has(key)) return true;
  }

  return false;
}
