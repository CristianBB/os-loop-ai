import type {
  SkillPackage,
  SkillValidationResult,
  SkillValidationIssue,
  SkillValidationSection,
  SkillValidationSeverity,
} from '@/types';
import type { SkillVersion } from '@/types/skill-version';
import type { ToolRegistry } from '@/lib/tools/tool-registry';

export interface SkillValidationDeps {
  toolRegistry: ToolRegistry;
}

const VALID_SEMVER = /^\d+\.\d+\.\d+$/;

/**
 * Validates a SkillVersion entity (new domain model).
 */
export function validateSkillVersion(
  version: SkillVersion,
  deps: SkillValidationDeps,
): SkillValidationResult {
  const issues: SkillValidationIssue[] = [];
  const pushIssue = (
    path: string,
    section: SkillValidationSection,
    severity: SkillValidationSeverity,
    message: string,
  ) => {
    issues.push({ path, section, severity, message });
  };

  // Version string
  if (!version.version || !VALID_SEMVER.test(version.version)) {
    pushIssue('version', 'metadata', 'error', 'version must be a valid semver string (e.g. 1.0.0)');
  }

  // Module source validation
  if (!version.moduleSource || version.moduleSource.trim().length === 0) {
    pushIssue('moduleSource', 'module', 'error', 'moduleSource must be a non-empty string containing the skill implementation');
  } else {
    if (!version.moduleSource.includes('execute')) {
      pushIssue('moduleSource', 'module', 'warning', 'moduleSource should export an "execute" function');
    }
  }

  // Manifest validation
  const manifest = version.manifest;
  if (manifest) {
    if (manifest.capabilities !== undefined) {
      if (!Array.isArray(manifest.capabilities) || manifest.capabilities.length === 0) {
        pushIssue('manifest.capabilities', 'manifest', 'error', 'manifest.capabilities must be a non-empty array');
      }
    }

    if (manifest.inputSchema !== undefined) {
      if (
        !manifest.inputSchema ||
        typeof manifest.inputSchema !== 'object' ||
        (manifest.inputSchema as Record<string, unknown>).type !== 'object'
      ) {
        pushIssue('manifest.inputSchema', 'manifest', 'error', 'manifest.inputSchema must be a JSON Schema with type "object"');
      }
    }

    if (manifest.outputSchema !== undefined) {
      if (
        !manifest.outputSchema ||
        typeof manifest.outputSchema !== 'object' ||
        (manifest.outputSchema as Record<string, unknown>).type !== 'object'
      ) {
        pushIssue('manifest.outputSchema', 'manifest', 'error', 'manifest.outputSchema must be a JSON Schema with type "object"');
      }
    }

    if (Array.isArray(manifest.permissions)) {
      for (let i = 0; i < manifest.permissions.length; i++) {
        const perm = manifest.permissions[i];
        if (!perm.scope || perm.scope.length === 0) {
          pushIssue(`manifest.permissions[${i}].scope`, 'manifest', 'error', `manifest.permissions[${i}].scope must be a non-empty string`);
        }
      }
    }

    if (Array.isArray(manifest.requiredBindings)) {
      for (let i = 0; i < manifest.requiredBindings.length; i++) {
        const binding = manifest.requiredBindings[i];
        if (!binding.name || binding.name.length === 0) {
          pushIssue(`manifest.requiredBindings[${i}].name`, 'manifest', 'error', `manifest.requiredBindings[${i}].name must be non-empty`);
        }
        if (!binding.scope || binding.scope.length === 0) {
          pushIssue(`manifest.requiredBindings[${i}].scope`, 'manifest', 'error', `manifest.requiredBindings[${i}].scope must be non-empty`);
        }
        if (!binding.description || binding.description.length === 0) {
          pushIssue(`manifest.requiredBindings[${i}].description`, 'manifest', 'error', `manifest.requiredBindings[${i}].description must be non-empty`);
        }
      }
    }

    if (Array.isArray(manifest.oauth)) {
      for (let i = 0; i < manifest.oauth.length; i++) {
        const oauth = manifest.oauth[i];
        if (!oauth.providerId || oauth.providerId.length === 0) {
          pushIssue(`manifest.oauth[${i}].providerId`, 'manifest', 'error', `manifest.oauth[${i}].providerId must be non-empty`);
        }
        if (!oauth.authorizationUrl || oauth.authorizationUrl.length === 0) {
          pushIssue(`manifest.oauth[${i}].authorizationUrl`, 'manifest', 'error', `manifest.oauth[${i}].authorizationUrl must be non-empty`);
        }
        if (!oauth.tokenUrl || oauth.tokenUrl.length === 0) {
          pushIssue(`manifest.oauth[${i}].tokenUrl`, 'manifest', 'error', `manifest.oauth[${i}].tokenUrl must be non-empty`);
        }
      }
    }

    if (Array.isArray(manifest.llmUsage)) {
      for (let i = 0; i < manifest.llmUsage.length; i++) {
        const usage = manifest.llmUsage[i];
        if (!usage.purposeId || usage.purposeId.length === 0) {
          pushIssue(`manifest.llmUsage[${i}].purposeId`, 'manifest', 'error', `manifest.llmUsage[${i}].purposeId must be non-empty`);
        }
      }
    }

    if (Array.isArray(manifest.tools)) {
      for (let i = 0; i < manifest.tools.length; i++) {
        const tool = manifest.tools[i];
        if (!tool.name || tool.name.length === 0) {
          pushIssue(`manifest.tools[${i}].name`, 'manifest', 'error', `manifest.tools[${i}].name must be non-empty`);
        }
        if (!tool.handlerExport || tool.handlerExport.length === 0) {
          pushIssue(`manifest.tools[${i}].handlerExport`, 'manifest', 'error', `manifest.tools[${i}].handlerExport must be non-empty`);
        }
      }
    }
  }

  // Required tools check
  for (const toolId of version.requiredTools) {
    const resolved = deps.toolRegistry.resolve(toolId);
    if (!resolved) {
      pushIssue('requiredTools', 'module', 'warning', `Required tool "${toolId}" not found in registry`);
    }
  }

  const errors = issues.filter((issue) => issue.severity === 'error').map((issue) => issue.message);
  const warnings = issues.filter((issue) => issue.severity === 'warning').map((issue) => issue.message);

  return {
    skillId: version.id,
    valid: !issues.some((issue) => issue.severity === 'error'),
    issues,
    errors,
    warnings,
  };
}

/**
 * @deprecated Use validateSkillVersion instead.
 * Validates a SkillPackage (legacy domain model).
 */
export function validateSkillDraft(
  draft: SkillPackage,
  deps: SkillValidationDeps,
): SkillValidationResult {
  const issues: SkillValidationIssue[] = [];
  const pushIssue = (
    path: string,
    section: SkillValidationSection,
    severity: SkillValidationSeverity,
    message: string,
  ) => {
    issues.push({ path, section, severity, message });
  };

  // Top-level fields
  if (!draft.name || draft.name.length === 0) {
    pushIssue('name', 'metadata', 'error', 'name must be a non-empty string');
  }
  if (!draft.version || !VALID_SEMVER.test(draft.version)) {
    pushIssue('version', 'metadata', 'error', 'version must be a valid semver string (e.g. 1.0.0)');
  }
  if (!draft.description || draft.description.length === 0) {
    pushIssue('description', 'metadata', 'error', 'description must be a non-empty string');
  }

  // Module source validation
  if (!draft.moduleSource || draft.moduleSource.trim().length === 0) {
    pushIssue('moduleSource', 'module', 'error', 'moduleSource must be a non-empty string containing the skill implementation');
  } else {
    if (!draft.moduleSource.includes('execute')) {
      pushIssue('moduleSource', 'module', 'warning', 'moduleSource should export an "execute" function');
    }
  }

  // Manifest validation
  const manifest = draft.manifest;
  if (manifest) {
    if (manifest.capabilities !== undefined) {
      if (!Array.isArray(manifest.capabilities) || manifest.capabilities.length === 0) {
        pushIssue('manifest.capabilities', 'manifest', 'error', 'manifest.capabilities must be a non-empty array');
      }
    }

    if (manifest.inputSchema !== undefined) {
      if (
        !manifest.inputSchema ||
        typeof manifest.inputSchema !== 'object' ||
        (manifest.inputSchema as Record<string, unknown>).type !== 'object'
      ) {
        pushIssue('manifest.inputSchema', 'manifest', 'error', 'manifest.inputSchema must be a JSON Schema with type "object"');
      }
    }

    if (manifest.outputSchema !== undefined) {
      if (
        !manifest.outputSchema ||
        typeof manifest.outputSchema !== 'object' ||
        (manifest.outputSchema as Record<string, unknown>).type !== 'object'
      ) {
        pushIssue('manifest.outputSchema', 'manifest', 'error', 'manifest.outputSchema must be a JSON Schema with type "object"');
      }
    }

    if (Array.isArray(manifest.permissions)) {
      for (let i = 0; i < manifest.permissions.length; i++) {
        const perm = manifest.permissions[i];
        if (!perm.scope || perm.scope.length === 0) {
          pushIssue(`manifest.permissions[${i}].scope`, 'manifest', 'error', `manifest.permissions[${i}].scope must be a non-empty string`);
        }
      }
    }

    if (Array.isArray(manifest.requiredBindings)) {
      for (let i = 0; i < manifest.requiredBindings.length; i++) {
        const binding = manifest.requiredBindings[i];
        if (!binding.name || binding.name.length === 0) {
          pushIssue(`manifest.requiredBindings[${i}].name`, 'manifest', 'error', `manifest.requiredBindings[${i}].name must be non-empty`);
        }
        if (!binding.scope || binding.scope.length === 0) {
          pushIssue(`manifest.requiredBindings[${i}].scope`, 'manifest', 'error', `manifest.requiredBindings[${i}].scope must be non-empty`);
        }
        if (!binding.description || binding.description.length === 0) {
          pushIssue(`manifest.requiredBindings[${i}].description`, 'manifest', 'error', `manifest.requiredBindings[${i}].description must be non-empty`);
        }
      }
    }

    if (Array.isArray(manifest.oauth)) {
      for (let i = 0; i < manifest.oauth.length; i++) {
        const oauth = manifest.oauth[i];
        if (!oauth.providerId || oauth.providerId.length === 0) {
          pushIssue(`manifest.oauth[${i}].providerId`, 'manifest', 'error', `manifest.oauth[${i}].providerId must be non-empty`);
        }
        if (!oauth.authorizationUrl || oauth.authorizationUrl.length === 0) {
          pushIssue(`manifest.oauth[${i}].authorizationUrl`, 'manifest', 'error', `manifest.oauth[${i}].authorizationUrl must be non-empty`);
        }
        if (!oauth.tokenUrl || oauth.tokenUrl.length === 0) {
          pushIssue(`manifest.oauth[${i}].tokenUrl`, 'manifest', 'error', `manifest.oauth[${i}].tokenUrl must be non-empty`);
        }
      }
    }

    if (Array.isArray(manifest.llmUsage)) {
      for (let i = 0; i < manifest.llmUsage.length; i++) {
        const usage = manifest.llmUsage[i];
        if (!usage.purposeId || usage.purposeId.length === 0) {
          pushIssue(`manifest.llmUsage[${i}].purposeId`, 'manifest', 'error', `manifest.llmUsage[${i}].purposeId must be non-empty`);
        }
      }
    }

    if (Array.isArray(manifest.tools)) {
      for (let i = 0; i < manifest.tools.length; i++) {
        const tool = manifest.tools[i];
        if (!tool.name || tool.name.length === 0) {
          pushIssue(`manifest.tools[${i}].name`, 'manifest', 'error', `manifest.tools[${i}].name must be non-empty`);
        }
        if (!tool.handlerExport || tool.handlerExport.length === 0) {
          pushIssue(`manifest.tools[${i}].handlerExport`, 'manifest', 'error', `manifest.tools[${i}].handlerExport must be non-empty`);
        }
      }
    }
  }

  // Required tools check
  for (const toolId of draft.requiredTools) {
    const resolved = deps.toolRegistry.resolve(toolId);
    if (!resolved) {
      pushIssue('requiredTools', 'module', 'warning', `Required tool "${toolId}" not found in registry`);
    }
  }

  const errors = issues.filter((issue) => issue.severity === 'error').map((issue) => issue.message);
  const warnings = issues.filter((issue) => issue.severity === 'warning').map((issue) => issue.message);

  return {
    skillId: draft.id,
    valid: !issues.some((issue) => issue.severity === 'error'),
    issues,
    errors,
    warnings,
  };
}
