/**
 * Domain error types for the skill orchestration layer.
 * These replace generic thrown strings with structured, catchable errors.
 */

export class SkillDomainError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'SkillDomainError';
    this.code = code;
  }
}

export class DuplicateSkillSlugError extends SkillDomainError {
  readonly slug: string;
  readonly workspaceId: string;
  readonly existingDefinitionId: string;

  constructor(slug: string, workspaceId: string, existingDefinitionId: string) {
    super(
      'DUPLICATE_SKILL_SLUG',
      `Skill definition with slug "${slug}" already exists in workspace "${workspaceId}" (id: ${existingDefinitionId})`,
    );
    this.name = 'DuplicateSkillSlugError';
    this.slug = slug;
    this.workspaceId = workspaceId;
    this.existingDefinitionId = existingDefinitionId;
  }
}

export class MissingSkillDefinitionError extends SkillDomainError {
  readonly identifier: string;
  readonly entityType: 'definition' | 'version' | 'instance';

  constructor(identifier: string, entityType: 'definition' | 'version' | 'instance' = 'definition') {
    super(
      'MISSING_SKILL_DEFINITION',
      `Skill ${entityType} not found: ${identifier}`,
    );
    this.name = 'MissingSkillDefinitionError';
    this.identifier = identifier;
    this.entityType = entityType;
  }
}

export class DuplicateInstanceKeyError extends SkillDomainError {
  readonly instanceKey: string;
  readonly workspaceId: string;

  constructor(instanceKey: string, workspaceId: string) {
    super(
      'DUPLICATE_INSTANCE_KEY',
      `Instance key "${instanceKey}" already exists in workspace "${workspaceId}"`,
    );
    this.name = 'DuplicateInstanceKeyError';
    this.instanceKey = instanceKey;
    this.workspaceId = workspaceId;
  }
}

export class AmbiguousSkillInstanceResolutionError extends SkillDomainError {
  readonly slug: string;
  readonly candidateInstanceIds: string[];
  readonly candidateInstanceKeys: string[];

  constructor(slug: string, candidates: Array<{ id: string; instanceKey: string }>) {
    super(
      'AMBIGUOUS_SKILL_INSTANCE_RESOLUTION',
      `Skill "${slug}" has ${candidates.length} active instances and no default. Specify an instanceId or instanceKey to disambiguate: ${candidates.map((c) => c.instanceKey).join(', ')}`,
    );
    this.name = 'AmbiguousSkillInstanceResolutionError';
    this.slug = slug;
    this.candidateInstanceIds = candidates.map((c) => c.id);
    this.candidateInstanceKeys = candidates.map((c) => c.instanceKey);
  }
}

export class IncompatibleSkillVersionUpgradeError extends SkillDomainError {
  readonly instanceId: string;
  readonly fromVersionId: string;
  readonly toVersionId: string;
  readonly missingRequirements: string[];
  readonly invalidatedBindings: string[];

  constructor(
    instanceId: string,
    fromVersionId: string,
    toVersionId: string,
    missingRequirements: string[],
    invalidatedBindings: string[],
  ) {
    const issues: string[] = [];
    if (missingRequirements.length > 0) {
      issues.push(`missing requirements: ${missingRequirements.join(', ')}`);
    }
    if (invalidatedBindings.length > 0) {
      issues.push(`invalidated bindings: ${invalidatedBindings.join(', ')}`);
    }
    super(
      'INCOMPATIBLE_SKILL_VERSION_UPGRADE',
      `Cannot upgrade instance "${instanceId}" from version "${fromVersionId}" to "${toVersionId}": ${issues.join('; ')}`,
    );
    this.name = 'IncompatibleSkillVersionUpgradeError';
    this.instanceId = instanceId;
    this.fromVersionId = fromVersionId;
    this.toVersionId = toVersionId;
    this.missingRequirements = missingRequirements;
    this.invalidatedBindings = invalidatedBindings;
  }
}

export class DuplicateSkillVersionError extends SkillDomainError {
  readonly version: string;
  readonly slug: string;
  readonly skillDefinitionId: string;

  constructor(version: string, slug: string, skillDefinitionId: string) {
    super(
      'DUPLICATE_SKILL_VERSION',
      `Version "${version}" already exists for skill definition "${slug}" (id: ${skillDefinitionId})`,
    );
    this.name = 'DuplicateSkillVersionError';
    this.version = version;
    this.slug = slug;
    this.skillDefinitionId = skillDefinitionId;
  }
}

export class InvalidSemverError extends SkillDomainError {
  readonly version: string;

  constructor(version: string) {
    super(
      'INVALID_SEMVER',
      `Invalid semver version: "${version}". Expected format: major.minor.patch (e.g. 1.0.0)`,
    );
    this.name = 'InvalidSemverError';
    this.version = version;
  }
}

export class InvalidSkillVersionStatusError extends SkillDomainError {
  readonly versionId: string;
  readonly currentStatus: string;
  readonly expectedStatuses: string[];

  constructor(versionId: string, currentStatus: string, expectedStatuses: string[]) {
    super(
      'INVALID_SKILL_VERSION_STATUS',
      `Cannot perform operation on version "${versionId}" in status "${currentStatus}". Must be one of: ${expectedStatuses.join(', ')}`,
    );
    this.name = 'InvalidSkillVersionStatusError';
    this.versionId = versionId;
    this.currentStatus = currentStatus;
    this.expectedStatuses = expectedStatuses;
  }
}

export class InvalidSkillSecretBindingError extends SkillDomainError {
  readonly instanceId: string;
  readonly requirementKey: string;
  readonly reason: string;

  constructor(instanceId: string, requirementKey: string, reason: string) {
    super(
      'INVALID_SKILL_SECRET_BINDING',
      `Invalid secret binding for instance "${instanceId}", requirement "${requirementKey}": ${reason}`,
    );
    this.name = 'InvalidSkillSecretBindingError';
    this.instanceId = instanceId;
    this.requirementKey = requirementKey;
    this.reason = reason;
  }
}
