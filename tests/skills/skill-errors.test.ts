import { describe, it, expect } from 'vitest';
import {
  SkillDomainError,
  DuplicateSkillSlugError,
  MissingSkillDefinitionError,
  DuplicateInstanceKeyError,
  AmbiguousSkillInstanceResolutionError,
  IncompatibleSkillVersionUpgradeError,
  InvalidSkillSecretBindingError,
  DuplicateSkillVersionError,
  InvalidSemverError,
  InvalidSkillVersionStatusError,
} from '@/lib/skills/skill-errors';

describe('SkillDomainError', () => {
  it('is an instance of Error', () => {
    const err = new SkillDomainError('TEST', 'test message');
    expect(err).toBeInstanceOf(Error);
    expect(err).toBeInstanceOf(SkillDomainError);
    expect(err.code).toBe('TEST');
    expect(err.message).toBe('test message');
  });
});

describe('DuplicateSkillSlugError', () => {
  it('carries slug, workspaceId, and existingDefinitionId', () => {
    const err = new DuplicateSkillSlugError('email-sender', 'ws-1', 'def-123');
    expect(err).toBeInstanceOf(SkillDomainError);
    expect(err).toBeInstanceOf(DuplicateSkillSlugError);
    expect(err.code).toBe('DUPLICATE_SKILL_SLUG');
    expect(err.slug).toBe('email-sender');
    expect(err.workspaceId).toBe('ws-1');
    expect(err.existingDefinitionId).toBe('def-123');
    expect(err.message).toContain('email-sender');
    expect(err.message).toContain('ws-1');
  });
});

describe('MissingSkillDefinitionError', () => {
  it('defaults entityType to definition', () => {
    const err = new MissingSkillDefinitionError('slug-x');
    expect(err).toBeInstanceOf(SkillDomainError);
    expect(err.code).toBe('MISSING_SKILL_DEFINITION');
    expect(err.identifier).toBe('slug-x');
    expect(err.entityType).toBe('definition');
    expect(err.message).toContain('definition');
  });

  it('supports version and instance entity types', () => {
    const verErr = new MissingSkillDefinitionError('v-1', 'version');
    expect(verErr.entityType).toBe('version');
    expect(verErr.message).toContain('version');

    const instErr = new MissingSkillDefinitionError('i-1', 'instance');
    expect(instErr.entityType).toBe('instance');
    expect(instErr.message).toContain('instance');
  });
});

describe('DuplicateInstanceKeyError', () => {
  it('carries instanceKey and workspaceId', () => {
    const err = new DuplicateInstanceKeyError('email-sender-prod', 'ws-1');
    expect(err).toBeInstanceOf(SkillDomainError);
    expect(err.code).toBe('DUPLICATE_INSTANCE_KEY');
    expect(err.instanceKey).toBe('email-sender-prod');
    expect(err.workspaceId).toBe('ws-1');
  });
});

describe('AmbiguousSkillInstanceResolutionError', () => {
  it('exposes candidate list from input', () => {
    const candidates = [
      { id: 'inst-1', instanceKey: 'email-prod' },
      { id: 'inst-2', instanceKey: 'email-staging' },
    ];
    const err = new AmbiguousSkillInstanceResolutionError('email-sender', candidates);
    expect(err).toBeInstanceOf(SkillDomainError);
    expect(err.code).toBe('AMBIGUOUS_SKILL_INSTANCE_RESOLUTION');
    expect(err.slug).toBe('email-sender');
    expect(err.candidateInstanceIds).toEqual(['inst-1', 'inst-2']);
    expect(err.candidateInstanceKeys).toEqual(['email-prod', 'email-staging']);
    expect(err.message).toContain('email-prod');
    expect(err.message).toContain('email-staging');
  });
});

describe('IncompatibleSkillVersionUpgradeError', () => {
  it('carries missing requirements and invalidated bindings', () => {
    const err = new IncompatibleSkillVersionUpgradeError(
      'inst-1',
      'ver-1',
      'ver-2',
      ['new-api-key'],
      ['old-token'],
    );
    expect(err).toBeInstanceOf(SkillDomainError);
    expect(err.code).toBe('INCOMPATIBLE_SKILL_VERSION_UPGRADE');
    expect(err.instanceId).toBe('inst-1');
    expect(err.fromVersionId).toBe('ver-1');
    expect(err.toVersionId).toBe('ver-2');
    expect(err.missingRequirements).toEqual(['new-api-key']);
    expect(err.invalidatedBindings).toEqual(['old-token']);
    expect(err.message).toContain('new-api-key');
    expect(err.message).toContain('old-token');
  });
});

describe('DuplicateSkillVersionError', () => {
  it('carries version, slug, and skillDefinitionId', () => {
    const err = new DuplicateSkillVersionError('1.0.0', 'email-sender', 'def-123');
    expect(err).toBeInstanceOf(SkillDomainError);
    expect(err.code).toBe('DUPLICATE_SKILL_VERSION');
    expect(err.version).toBe('1.0.0');
    expect(err.slug).toBe('email-sender');
    expect(err.skillDefinitionId).toBe('def-123');
    expect(err.message).toContain('1.0.0');
    expect(err.message).toContain('email-sender');
  });
});

describe('InvalidSemverError', () => {
  it('carries the invalid version string', () => {
    const err = new InvalidSemverError('not-semver');
    expect(err).toBeInstanceOf(SkillDomainError);
    expect(err.code).toBe('INVALID_SEMVER');
    expect(err.version).toBe('not-semver');
    expect(err.message).toContain('not-semver');
    expect(err.message).toContain('major.minor.patch');
  });
});

describe('InvalidSkillVersionStatusError', () => {
  it('carries versionId, currentStatus, and expectedStatuses', () => {
    const err = new InvalidSkillVersionStatusError('ver-1', 'ready', ['draft', 'validated']);
    expect(err).toBeInstanceOf(SkillDomainError);
    expect(err.code).toBe('INVALID_SKILL_VERSION_STATUS');
    expect(err.versionId).toBe('ver-1');
    expect(err.currentStatus).toBe('ready');
    expect(err.expectedStatuses).toEqual(['draft', 'validated']);
    expect(err.message).toContain('ready');
    expect(err.message).toContain('draft, validated');
  });
});

describe('InvalidSkillSecretBindingError', () => {
  it('carries instanceId, requirementKey, and reason', () => {
    const err = new InvalidSkillSecretBindingError('inst-1', 'api-key', 'vault reference expired');
    expect(err).toBeInstanceOf(SkillDomainError);
    expect(err.code).toBe('INVALID_SKILL_SECRET_BINDING');
    expect(err.instanceId).toBe('inst-1');
    expect(err.requirementKey).toBe('api-key');
    expect(err.reason).toBe('vault reference expired');
    expect(err.message).toContain('vault reference expired');
  });
});
