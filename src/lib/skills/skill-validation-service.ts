import type {
  SkillDraft,
  SkillStep,
  SkillValidationResult,
  SkillValidationIssue,
  SkillValidationSection,
  SkillValidationSeverity,
} from '@/types';
import type { ToolRegistry } from '@/lib/tools/tool-registry';

export interface SkillValidationDeps {
  toolRegistry: ToolRegistry;
}

const VALID_SEMVER = /^\d+\.\d+\.\d+$/;

export function validateSkillDraft(
  draft: SkillDraft,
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

  // Manifest validation
  const manifest = draft.manifest;
  if (manifest) {
    if (manifest.capabilities !== undefined) {
      if (!Array.isArray(manifest.capabilities) || manifest.capabilities.length === 0) {
        pushIssue(
          'manifest.capabilities',
          'manifest',
          'error',
          'manifest.capabilities must be a non-empty array',
        );
      }
    }

    if (manifest.inputSchema !== undefined) {
      if (
        !manifest.inputSchema ||
        typeof manifest.inputSchema !== 'object' ||
        (manifest.inputSchema as Record<string, unknown>).type !== 'object'
      ) {
        pushIssue(
          'manifest.inputSchema',
          'manifest',
          'error',
          'manifest.inputSchema must be a JSON Schema with type "object"',
        );
      }
    }

    if (manifest.outputSchema !== undefined) {
      if (
        !manifest.outputSchema ||
        typeof manifest.outputSchema !== 'object' ||
        (manifest.outputSchema as Record<string, unknown>).type !== 'object'
      ) {
        pushIssue(
          'manifest.outputSchema',
          'manifest',
          'error',
          'manifest.outputSchema must be a JSON Schema with type "object"',
        );
      }
    }

    // Permission audit
    if (Array.isArray(manifest.permissions)) {
      for (let i = 0; i < manifest.permissions.length; i++) {
        const perm = manifest.permissions[i];
        if (!perm.scope || perm.scope.length === 0) {
          pushIssue(
            `manifest.permissions[${i}].scope`,
            'manifest',
            'error',
            `manifest.permissions[${i}].scope must be a non-empty string`,
          );
        }
      }
    }

    // Binding check
    if (Array.isArray(manifest.requiredBindings)) {
      for (let i = 0; i < manifest.requiredBindings.length; i++) {
        const binding = manifest.requiredBindings[i];
        if (!binding.name || binding.name.length === 0) {
          pushIssue(
            `manifest.requiredBindings[${i}].name`,
            'manifest',
            'error',
            `manifest.requiredBindings[${i}].name must be non-empty`,
          );
        }
        if (!binding.scope || binding.scope.length === 0) {
          pushIssue(
            `manifest.requiredBindings[${i}].scope`,
            'manifest',
            'error',
            `manifest.requiredBindings[${i}].scope must be non-empty`,
          );
        }
        if (!binding.description || binding.description.length === 0) {
          pushIssue(
            `manifest.requiredBindings[${i}].description`,
            'manifest',
            'error',
            `manifest.requiredBindings[${i}].description must be non-empty`,
          );
        }
      }
    }
  }

  // Step validation
  validateSteps(draft.steps, issues, deps, 'steps');

  const errors = issues
    .filter((issue) => issue.severity === 'error')
    .map((issue) => issue.message);
  const warnings = issues
    .filter((issue) => issue.severity === 'warning')
    .map((issue) => issue.message);

  return {
    skillId: draft.id,
    valid: !issues.some((issue) => issue.severity === 'error'),
    issues,
    errors,
    warnings,
  };
}

function validateSteps(
  steps: SkillStep[],
  issues: SkillValidationIssue[],
  deps: SkillValidationDeps,
  path: string,
): void {
  const pushIssue = (
    issuePath: string,
    severity: SkillValidationSeverity,
    message: string,
  ) => {
    issues.push({ path: issuePath, section: 'steps', severity, message });
  };

  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    const stepPath = `${path}[${i}]`;

    switch (step.type) {
      case 'tool_call':
        if (!step.toolId || step.toolId.length === 0) {
          pushIssue(
            `${stepPath}.toolId`,
            'error',
            `${stepPath}.toolId must be a non-empty string`,
          );
        } else {
          const resolved = deps.toolRegistry.resolve(step.toolId);
          if (!resolved) {
            pushIssue(
              stepPath,
              'warning',
              `${stepPath}: tool "${step.toolId}" not found in registry`,
            );
          }
        }
        break;

      case 'llm_call':
        if (!step.prompt || step.prompt.length === 0) {
          pushIssue(
            `${stepPath}.prompt`,
            'error',
            `${stepPath}.prompt must be a non-empty string`,
          );
        }
        break;

      case 'condition':
        if (!step.expression || step.expression.length === 0) {
          pushIssue(
            `${stepPath}.expression`,
            'error',
            `${stepPath}.expression must be a non-empty string`,
          );
        }
        validateSteps(step.ifTrue, issues, deps, `${stepPath}.ifTrue`);
        validateSteps(step.ifFalse, issues, deps, `${stepPath}.ifFalse`);
        break;

      case 'loop':
        if (!step.collection || step.collection.length === 0) {
          pushIssue(
            `${stepPath}.collection`,
            'error',
            `${stepPath}.collection must be a non-empty string`,
          );
        }
        if (!step.itemVar || step.itemVar.length === 0) {
          pushIssue(
            `${stepPath}.itemVar`,
            'error',
            `${stepPath}.itemVar must be a non-empty string`,
          );
        }
        if (!Array.isArray(step.body) || step.body.length === 0) {
          pushIssue(
            `${stepPath}.body`,
            'error',
            `${stepPath}.body must be a non-empty array`,
          );
        } else {
          validateSteps(step.body, issues, deps, `${stepPath}.body`);
        }
        break;

      case 'invoke_skill':
        if (!step.skillId || step.skillId.length === 0) {
          pushIssue(
            `${stepPath}.skillId`,
            'error',
            `${stepPath}.skillId must be a non-empty string`,
          );
        }
        break;

      case 'return':
        // Always valid
        break;
    }
  }
}
