import { describe, it, expect } from 'vitest';
import { toSkillDefinitionRecord, fromSkillDefinitionRecord } from '@/lib/db/mappers/skill-definition.mapper';
import { toSkillVersionRecord, fromSkillVersionRecord } from '@/lib/db/mappers/skill-version.mapper';
import { toSkillInstanceRecord, fromSkillInstanceRecord } from '@/lib/db/mappers/skill-instance.mapper';
import { toSecretBindingRecord, fromSecretBindingRecord } from '@/lib/db/mappers/secret-binding.mapper';
import {
  toSkillNormalizationAuditRecordRow,
  fromSkillNormalizationAuditRecordRow,
} from '@/lib/db/mappers/skill-normalization-audit.mapper';
import type { SkillDefinition } from '@/types/skill-definition';
import type { SkillVersion } from '@/types/skill-version';
import type { SkillInstance } from '@/types/skill-instance';
import type { SecretBinding } from '@/types/secret-binding';
import type { SkillNormalizationAuditRecord } from '@/types/skill-read-models';
import type { IsoDateString, UUIDv7 } from '@/types/common';

const ts = '2025-01-01T00:00:00.000Z' as IsoDateString;
const id = (s: string) => s as UUIDv7;

const sampleDefinition: SkillDefinition = {
  id: id('def-0001'),
  workspaceId: 'workspace-1',
  slug: 'my-skill',
  displayName: 'My Skill',
  description: 'A test skill definition',
  sourceType: 'local',
  lifecycleStatus: 'ready',
  latestVersionId: id('ver-0001'),
  defaultInstanceId: id('inst-0001'),
  tags: ['tag-a', 'tag-b'],
  archivedAt: null,
  metadata: { key: 'value' },
  createdAt: ts,
  updatedAt: ts,
};

const sampleVersion: SkillVersion = {
  id: id('ver-0001'),
  workspaceId: 'workspace-1',
  skillDefinitionId: id('def-0001'),
  version: '1.0.0',
  status: 'ready',
  manifest: {
    schemaVersion: '2.0',
    capabilities: ['summarize'],
    requiredBindings: [],
    permissions: [],
    inputSchema: {},
    outputSchema: {},
    compatibilityRequirements: [],
    oauth: [],
    llmUsage: [],
    wasm: [],
    views: [],
    tools: [],
    lifecycleHooks: [],
    sandbox: {
      isolation: 'standard',
      maxExecutionMs: 5000,
      maxMemoryMB: 128,
      allowedGlobals: [],
      networkRules: [],
    },
  },
  moduleSource: 'export default {}',
  compiledModule: null,
  configSchema: null,
  secretRequirements: [],
  capabilitySummary: ['Summarize text'],
  changelog: 'Initial release',
  compatibilityHash: 'abc123',
  runtimeDependencies: [],
  requiredTools: [],
  docs: null,
  createdBy: 'user',
  metadata: {},
  createdAt: ts,
  updatedAt: ts,
};

const sampleInstance: SkillInstance = {
  id: id('inst-0001'),
  workspaceId: 'workspace-1',
  skillDefinitionId: id('def-0001'),
  selectedVersionId: id('ver-0001'),
  instanceKey: 'my-skill-default',
  displayName: 'My Skill (default)',
  purpose: 'Primary usage',
  status: 'ready',
  isDefault: true,
  configValues: { timeout: 30 },
  lastValidationAt: ts,
  lastUsedAt: null,
  archivedAt: null,
  metadata: {},
  createdAt: ts,
  updatedAt: ts,
};

const sampleBinding: SecretBinding = {
  id: id('bind-0001'),
  workspaceId: 'workspace-1',
  skillInstanceId: id('inst-0001'),
  requirementKey: 'api_key',
  vaultSecretRef: 'vault://secrets/api-key',
  status: 'active',
  lastValidatedAt: ts,
  metadata: {},
  createdAt: ts,
  updatedAt: ts,
};

const sampleAudit: SkillNormalizationAuditRecord = {
  id: id('audit-0001'),
  workspaceId: 'workspace-1',
  canonicalSkillDefinitionId: id('def-0001'),
  duplicateSkillDefinitionIds: [id('def-0002'), id('def-0003')],
  createdVersionIds: [id('ver-0002')],
  createdInstanceIds: [id('inst-0002')],
  archivedSkillDefinitionIds: [id('def-0002'), id('def-0003')],
  notes: 'Merged duplicates during import',
  createdAt: ts,
};

describe('SkillDefinition mapper round-trip', () => {
  it('fromSkillDefinitionRecord(toSkillDefinitionRecord(domain)) equals domain', () => {
    const record = toSkillDefinitionRecord(sampleDefinition);
    const result = fromSkillDefinitionRecord(record);
    expect(result).toEqual(sampleDefinition);
  });

  it('preserves all fields including nullable ones', () => {
    const withNulls: SkillDefinition = {
      ...sampleDefinition,
      latestVersionId: null,
      defaultInstanceId: null,
      archivedAt: null,
    };
    const result = fromSkillDefinitionRecord(toSkillDefinitionRecord(withNulls));
    expect(result).toEqual(withNulls);
  });

  it('preserves metadata object', () => {
    const withMeta: SkillDefinition = {
      ...sampleDefinition,
      metadata: { nested: { deep: true }, count: 42 },
    };
    const result = fromSkillDefinitionRecord(toSkillDefinitionRecord(withMeta));
    expect(result.metadata).toEqual({ nested: { deep: true }, count: 42 });
  });
});

describe('SkillVersion mapper round-trip', () => {
  it('fromSkillVersionRecord(toSkillVersionRecord(domain)) equals domain', () => {
    const record = toSkillVersionRecord(sampleVersion);
    const result = fromSkillVersionRecord(record);
    expect(result).toEqual(sampleVersion);
  });

  it('preserves manifest structure', () => {
    const result = fromSkillVersionRecord(toSkillVersionRecord(sampleVersion));
    expect(result.manifest).toEqual(sampleVersion.manifest);
  });

  it('preserves secretRequirements array', () => {
    const withSecrets: SkillVersion = {
      ...sampleVersion,
      secretRequirements: [
        {
          key: 'api_key',
          label: 'API Key',
          description: 'Required for auth',
          required: true,
          secretKind: 'api_key',
          allowReuseAcrossInstances: false,
          metadata: {},
        },
      ],
    };
    const result = fromSkillVersionRecord(toSkillVersionRecord(withSecrets));
    expect(result.secretRequirements).toEqual(withSecrets.secretRequirements);
  });
});

describe('SkillInstance mapper round-trip', () => {
  it('fromSkillInstanceRecord(toSkillInstanceRecord(domain)) equals domain', () => {
    const record = toSkillInstanceRecord(sampleInstance);
    const result = fromSkillInstanceRecord(record);
    expect(result).toEqual(sampleInstance);
  });

  it('preserves configValues object', () => {
    const withConfig: SkillInstance = {
      ...sampleInstance,
      configValues: { timeout: 60, retries: 3, endpoint: 'https://api.example.com' },
    };
    const result = fromSkillInstanceRecord(toSkillInstanceRecord(withConfig));
    expect(result.configValues).toEqual(withConfig.configValues);
  });

  it('preserves boolean isDefault flag', () => {
    const notDefault: SkillInstance = { ...sampleInstance, isDefault: false };
    const result = fromSkillInstanceRecord(toSkillInstanceRecord(notDefault));
    expect(result.isDefault).toBe(false);
  });
});

describe('SecretBinding mapper round-trip', () => {
  it('fromSecretBindingRecord(toSecretBindingRecord(domain)) equals domain', () => {
    const record = toSecretBindingRecord(sampleBinding);
    const result = fromSecretBindingRecord(record);
    expect(result).toEqual(sampleBinding);
  });

  it('preserves all status values', () => {
    const statuses: SecretBinding['status'][] = ['active', 'missing', 'invalid', 'rotated'];
    for (const status of statuses) {
      const binding: SecretBinding = { ...sampleBinding, status };
      const result = fromSecretBindingRecord(toSecretBindingRecord(binding));
      expect(result.status).toBe(status);
    }
  });
});

describe('SkillNormalizationAuditRecord mapper round-trip', () => {
  it('fromSkillNormalizationAuditRecordRow(toSkillNormalizationAuditRecordRow(domain)) equals domain', () => {
    const row = toSkillNormalizationAuditRecordRow(sampleAudit);
    const result = fromSkillNormalizationAuditRecordRow(row);
    expect(result).toEqual(sampleAudit);
  });

  it('preserves array fields', () => {
    const result = fromSkillNormalizationAuditRecordRow(toSkillNormalizationAuditRecordRow(sampleAudit));
    expect(result.duplicateSkillDefinitionIds).toEqual(sampleAudit.duplicateSkillDefinitionIds);
    expect(result.createdVersionIds).toEqual(sampleAudit.createdVersionIds);
    expect(result.createdInstanceIds).toEqual(sampleAudit.createdInstanceIds);
    expect(result.archivedSkillDefinitionIds).toEqual(sampleAudit.archivedSkillDefinitionIds);
  });

  it('preserves null notes', () => {
    const withNullNotes: SkillNormalizationAuditRecord = { ...sampleAudit, notes: null };
    const result = fromSkillNormalizationAuditRecordRow(toSkillNormalizationAuditRecordRow(withNullNotes));
    expect(result.notes).toBeNull();
  });
});
