import { describe, it, expect } from 'vitest';
import type { IsoDateString, UUIDv7 } from '@/types';
import type {
  SkillFamilyListItem,
  SkillVersionListItem,
  SkillInstanceListItem,
  SkillFamilyDetailView,
  SkillInstanceUpgradeResult,
  SkillNormalizationAuditRecord,
} from '@/types/skill-read-models';

const ts = '2025-01-15T10:30:00.000Z' as IsoDateString;
const id1 = '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7;
const id2 = '01942e8f-8e3a-7000-8000-000000000002' as UUIDv7;
const id3 = '01942e8f-8e3a-7000-8000-000000000003' as UUIDv7;
const id4 = '01942e8f-8e3a-7000-8000-000000000004' as UUIDv7;

describe('SkillFamilyListItem', () => {
  it('can be instantiated with all fields', () => {
    const item: SkillFamilyListItem = {
      skillDefinitionId: id1,
      slug: 'email-manager',
      displayName: 'Email Manager',
      description: 'Manages email',
      sourceType: 'generated',
      lifecycleStatus: 'ready',
      latestVersion: '1.2.0',
      instanceCount: 3,
      readyInstanceCount: 2,
      needsReconfigurationInstanceCount: 1,
      defaultInstanceId: id2,
      updatedAt: ts,
      workspaceSupport: 'none',
      hasViews: false,
      bridgeRequirement: 'never',
    };
    expect(item.slug).toBe('email-manager');
    expect(item.instanceCount).toBe(3);
    expect(item.readyInstanceCount).toBe(2);
    expect(item.needsReconfigurationInstanceCount).toBe(1);
  });

  it('supports null latestVersion and defaultInstanceId', () => {
    const item: SkillFamilyListItem = {
      skillDefinitionId: id1,
      slug: 'new-skill',
      displayName: 'New Skill',
      description: 'A draft skill',
      sourceType: 'local',
      lifecycleStatus: 'draft',
      latestVersion: null,
      instanceCount: 0,
      readyInstanceCount: 0,
      needsReconfigurationInstanceCount: 0,
      defaultInstanceId: null,
      updatedAt: ts,
      workspaceSupport: 'none',
      hasViews: false,
      bridgeRequirement: 'never',
    };
    expect(item.latestVersion).toBeNull();
    expect(item.defaultInstanceId).toBeNull();
  });
});

describe('SkillVersionListItem', () => {
  it('can be instantiated with all fields', () => {
    const item: SkillVersionListItem = {
      skillVersionId: id2,
      version: '1.0.0',
      status: 'ready',
      changelog: 'Initial release',
      createdAt: ts,
      createdBy: 'user',
      compatibilityHash: 'abc123',
    };
    expect(item.version).toBe('1.0.0');
    expect(item.status).toBe('ready');
    expect(item.changelog).toBe('Initial release');
  });

  it('supports null changelog', () => {
    const item: SkillVersionListItem = {
      skillVersionId: id2,
      version: '0.1.0',
      status: 'draft',
      changelog: null,
      createdAt: ts,
      createdBy: 'agent',
      compatibilityHash: 'def456',
    };
    expect(item.changelog).toBeNull();
  });
});

describe('SkillInstanceListItem', () => {
  it('can be instantiated with all fields', () => {
    const item: SkillInstanceListItem = {
      skillInstanceId: id3,
      instanceKey: 'email-personal',
      displayName: 'Email (Personal)',
      purpose: 'Personal email',
      selectedVersion: '1.0.0',
      status: 'ready',
      isDefault: true,
      missingSecretRequirementCount: 0,
      missingConfigRequirementCount: 0,
      updatedAt: ts,
      lastUsedAt: ts,
    };
    expect(item.instanceKey).toBe('email-personal');
    expect(item.isDefault).toBe(true);
    expect(item.missingSecretRequirementCount).toBe(0);
  });

  it('represents an instance needing reconfiguration', () => {
    const item: SkillInstanceListItem = {
      skillInstanceId: id3,
      instanceKey: 'email-work',
      displayName: 'Email (Work)',
      purpose: null,
      selectedVersion: '2.0.0',
      status: 'needs_reconfiguration',
      isDefault: false,
      missingSecretRequirementCount: 2,
      missingConfigRequirementCount: 1,
      updatedAt: ts,
      lastUsedAt: null,
    };
    expect(item.status).toBe('needs_reconfiguration');
    expect(item.missingSecretRequirementCount).toBe(2);
    expect(item.missingConfigRequirementCount).toBe(1);
  });
});

describe('SkillFamilyDetailView', () => {
  it('composes family, versions, instances, and secret requirements', () => {
    const view: SkillFamilyDetailView = {
      family: {
        skillDefinitionId: id1,
        slug: 'email-manager',
        displayName: 'Email Manager',
        description: 'Manages email',
        sourceType: 'generated',
        lifecycleStatus: 'ready',
        latestVersion: '1.1.0',
        instanceCount: 2,
        readyInstanceCount: 1,
        needsReconfigurationInstanceCount: 1,
        defaultInstanceId: id3,
        updatedAt: ts,
        workspaceSupport: 'required',
        hasViews: true,
        bridgeRequirement: 'never',
      },
      versions: [
        {
          skillVersionId: id2,
          version: '1.0.0',
          status: 'ready',
          changelog: null,
          createdAt: ts,
          createdBy: 'user',
          compatibilityHash: 'hash1',
        },
        {
          skillVersionId: id4,
          version: '1.1.0',
          status: 'ready',
          changelog: 'Added oauth',
          createdAt: ts,
          createdBy: 'agent',
          compatibilityHash: 'hash2',
        },
      ],
      instances: [
        {
          skillInstanceId: id3,
          instanceKey: 'email-personal',
          displayName: 'Personal',
          purpose: null,
          selectedVersion: '1.1.0',
          status: 'ready',
          isDefault: true,
          missingSecretRequirementCount: 0,
          missingConfigRequirementCount: 0,
          updatedAt: ts,
          lastUsedAt: ts,
        },
      ],
      secretRequirementsByVersion: {
        [id4]: [
          {
            key: 'oauth-token',
            label: 'OAuth Token',
            description: null,
            required: true,
            secretKind: 'oauth_client',
            allowReuseAcrossInstances: false,
            metadata: {},
          },
        ],
      },
      defaultInstanceId: id3,
    };
    expect(view.versions).toHaveLength(2);
    expect(view.instances).toHaveLength(1);
    expect(view.secretRequirementsByVersion[id4]).toHaveLength(1);
    expect(view.defaultInstanceId).toBe(id3);
  });
});

describe('SkillInstanceUpgradeResult', () => {
  it('represents a clean upgrade', () => {
    const result: SkillInstanceUpgradeResult = {
      skillInstanceId: id3,
      previousVersionId: id2,
      targetVersionId: id4,
      preservedBindingKeys: ['api-token'],
      missingRequirementKeys: [],
      invalidatedBindingKeys: [],
      preservedConfigKeys: ['apiUrl'],
      missingConfigKeys: [],
      resultingStatus: 'ready',
      userActionRequired: false,
    };
    expect(result.resultingStatus).toBe('ready');
    expect(result.userActionRequired).toBe(false);
  });

  it('represents an upgrade requiring reconfiguration', () => {
    const result: SkillInstanceUpgradeResult = {
      skillInstanceId: id3,
      previousVersionId: id2,
      targetVersionId: id4,
      preservedBindingKeys: ['api-token'],
      missingRequirementKeys: ['new-secret'],
      invalidatedBindingKeys: ['old-secret'],
      preservedConfigKeys: ['apiUrl'],
      missingConfigKeys: ['newField'],
      resultingStatus: 'needs_reconfiguration',
      userActionRequired: true,
    };
    expect(result.resultingStatus).toBe('needs_reconfiguration');
    expect(result.userActionRequired).toBe(true);
    expect(result.missingRequirementKeys).toContain('new-secret');
    expect(result.missingConfigKeys).toContain('newField');
  });
});

describe('SkillNormalizationAuditRecord', () => {
  it('can be instantiated with all fields', () => {
    const record: SkillNormalizationAuditRecord = {
      id: id1,
      workspaceId: 'default',
      canonicalSkillDefinitionId: id2,
      duplicateSkillDefinitionIds: [id3, id4],
      createdVersionIds: [],
      createdInstanceIds: [],
      archivedSkillDefinitionIds: [id3, id4],
      notes: 'Merged 2 duplicates of email-manager',
      createdAt: ts,
    };
    expect(record.duplicateSkillDefinitionIds).toHaveLength(2);
    expect(record.archivedSkillDefinitionIds).toHaveLength(2);
    expect(record.notes).toContain('email-manager');
  });

  it('supports null notes', () => {
    const record: SkillNormalizationAuditRecord = {
      id: id1,
      workspaceId: 'default',
      canonicalSkillDefinitionId: id2,
      duplicateSkillDefinitionIds: [id3],
      createdVersionIds: [],
      createdInstanceIds: [],
      archivedSkillDefinitionIds: [id3],
      notes: null,
      createdAt: ts,
    };
    expect(record.notes).toBeNull();
  });
});
