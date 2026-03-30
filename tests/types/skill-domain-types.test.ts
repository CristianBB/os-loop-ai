import { describe, it, expect } from 'vitest';
import type { IsoDateString, UUIDv7 } from '@/types';
import type { SkillDefinition, SkillDefinitionLifecycleStatus } from '@/types/skill-definition';
import type { SkillVersion, SkillVersionStatus } from '@/types/skill-version';
import type { SkillInstance, SkillInstanceStatus } from '@/types/skill-instance';
import type { SecretRequirementDefinition, SecretBinding, SecretKind, SecretBindingStatus } from '@/types/secret-binding';
import type { VersionCompatibilityResult } from '@/types/skill-compatibility';
import type { SkillConfigSchema } from '@/types/skill-config-schema';
import type { SkillManifest, LlmUsageKind } from '@/types/skill-manifest';
import type { SkillExecutionResult } from '@/types/skill';
import type { SkillModuleExecutionResult } from '@/types/skill-module';

const ts = '2025-01-15T10:30:00.000Z' as IsoDateString;
const id1 = '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7;
const id2 = '01942e8f-8e3a-7000-8000-000000000002' as UUIDv7;
const id3 = '01942e8f-8e3a-7000-8000-000000000003' as UUIDv7;
const id4 = '01942e8f-8e3a-7000-8000-000000000004' as UUIDv7;

const fullManifest: SkillManifest = {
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
  sandbox: { isolation: 'standard', maxExecutionMs: 30000, maxMemoryMB: 64, allowedGlobals: [], networkRules: [] },
  supportedPlatforms: [],
  bridgeRequirement: 'never',
  workspaceSupport: 'none',
  workspaceSchemaVersion: null,
  longRunningSupport: 'none',
  userInputSupport: false,
  artifactVersioningSupport: false,
  executionMode: 'declarative',
  agenticConfig: {
    enabled: false,
    requiresWorkspace: false,
    supportsBackgroundExecution: false,
    supportsRoleBasedExecution: false,
    maxStepsPerRun: null,
    defaultStepBudget: null,
  },
};

describe('SkillDefinition', () => {
  it('can be instantiated with all required fields', () => {
    const def: SkillDefinition = {
      id: id1,
      workspaceId: 'default',
      slug: 'email-manager',
      displayName: 'Email Manager',
      description: 'Manages email operations',
      sourceType: 'generated',
      lifecycleStatus: 'ready',
      latestVersionId: id2,
      defaultInstanceId: id3,
      tags: ['email', 'productivity'],
      archivedAt: null,
      metadata: {},
      createdAt: ts,
      updatedAt: ts,
    };
    expect(def.slug).toBe('email-manager');
    expect(def.lifecycleStatus).toBe('ready');
    expect(def.tags).toHaveLength(2);
  });

  it('supports all lifecycle statuses', () => {
    const statuses: SkillDefinitionLifecycleStatus[] = ['draft', 'ready', 'deprecated', 'archived'];
    expect(statuses).toHaveLength(4);
  });
});

describe('SkillVersion', () => {
  it('can be instantiated with all required fields', () => {
    const ver: SkillVersion = {
      id: id2,
      workspaceId: 'default',
      skillDefinitionId: id1,
      version: '1.0.0',
      status: 'ready',
      manifest: fullManifest,
      moduleSource: 'export async function execute(args, host) { return { result: "ok" }; }',
      compiledModule: null,
      uiModuleSource: null,
      configSchema: null,
      secretRequirements: [],
      capabilitySummary: ['summarize'],
      changelog: null,
      compatibilityHash: 'abc123',
      runtimeDependencies: [],
      requiredTools: [],
      docs: null,
      createdBy: 'user',
      metadata: {},
      createdAt: ts,
      updatedAt: ts,
    };
    expect(ver.version).toBe('1.0.0');
    expect(ver.status).toBe('ready');
    expect(ver.manifest.schemaVersion).toBe('2.0');
  });

  it('supports all version statuses', () => {
    const statuses: SkillVersionStatus[] = ['draft', 'validated', 'ready', 'failed', 'deprecated'];
    expect(statuses).toHaveLength(5);
  });

  it('holds secret requirements from the version manifest', () => {
    const req: SecretRequirementDefinition = {
      key: 'api-token',
      label: 'API Token',
      description: 'Token for API access',
      required: true,
      secretKind: 'api_key',
      allowReuseAcrossInstances: false,
      metadata: {},
    };
    const ver: SkillVersion = {
      id: id2,
      workspaceId: 'default',
      skillDefinitionId: id1,
      version: '1.0.0',
      status: 'ready',
      manifest: fullManifest,
      moduleSource: '',
      compiledModule: null,
      uiModuleSource: null,
      configSchema: null,
      secretRequirements: [req],
      capabilitySummary: [],
      changelog: null,
      compatibilityHash: 'hash',
      runtimeDependencies: [],
      requiredTools: [],
      docs: null,
      createdBy: 'agent',
      metadata: {},
      createdAt: ts,
      updatedAt: ts,
    };
    expect(ver.secretRequirements).toHaveLength(1);
    expect(ver.secretRequirements[0].key).toBe('api-token');
  });
});

describe('SkillInstance', () => {
  it('can be instantiated with all required fields', () => {
    const inst: SkillInstance = {
      id: id3,
      workspaceId: 'default',
      skillDefinitionId: id1,
      selectedVersionId: id2,
      instanceKey: 'email-manager-personal',
      displayName: 'Email Manager (Personal)',
      purpose: 'Personal email account',
      status: 'ready',
      isDefault: true,
      configValues: { maxEmails: 50 },
      lastValidationAt: ts,
      lastUsedAt: null,
      archivedAt: null,
      metadata: {},
      createdAt: ts,
      updatedAt: ts,
    };
    expect(inst.instanceKey).toBe('email-manager-personal');
    expect(inst.isDefault).toBe(true);
    expect(inst.configValues).toEqual({ maxEmails: 50 });
  });

  it('supports all instance statuses', () => {
    const statuses: SkillInstanceStatus[] = [
      'draft', 'configuring', 'ready', 'needs_reconfiguration', 'error', 'disabled', 'archived',
    ];
    expect(statuses).toHaveLength(7);
  });
});

describe('SecretRequirementDefinition', () => {
  it('can be instantiated with all fields', () => {
    const req: SecretRequirementDefinition = {
      key: 'oauth-client-id',
      label: 'OAuth Client ID',
      description: 'Client ID for OAuth flow',
      required: true,
      secretKind: 'oauth_client',
      allowReuseAcrossInstances: true,
      metadata: { provider: 'generic' },
    };
    expect(req.key).toBe('oauth-client-id');
    expect(req.secretKind).toBe('oauth_client');
    expect(req.allowReuseAcrossInstances).toBe(true);
  });

  it('supports all secret kinds', () => {
    const kinds: SecretKind[] = [
      'token', 'password', 'api_key', 'oauth_client', 'oauth_refresh_token', 'certificate', 'generic',
    ];
    expect(kinds).toHaveLength(7);
  });
});

describe('SecretBinding', () => {
  it('can be instantiated with all required fields', () => {
    const binding: SecretBinding = {
      id: id4,
      workspaceId: 'default',
      skillInstanceId: id3,
      requirementKey: 'api-token',
      vaultSecretRef: 'secret-record-123',
      status: 'active',
      lastValidatedAt: ts,
      metadata: {},
      createdAt: ts,
      updatedAt: ts,
    };
    expect(binding.skillInstanceId).toBe(id3);
    expect(binding.requirementKey).toBe('api-token');
    expect(binding.status).toBe('active');
  });

  it('supports all binding statuses', () => {
    const statuses: SecretBindingStatus[] = ['active', 'missing', 'invalid', 'rotated'];
    expect(statuses).toHaveLength(4);
  });
});

describe('VersionCompatibilityResult', () => {
  it('represents a compatible version switch', () => {
    const result: VersionCompatibilityResult = {
      preservedBindings: ['api-token', 'webhook-url'],
      missingRequirements: [],
      invalidatedBindings: [],
      requiredUserAction: false,
      resultingInstanceStatus: 'ready',
    };
    expect(result.requiredUserAction).toBe(false);
    expect(result.resultingInstanceStatus).toBe('ready');
  });

  it('represents an incompatible version switch requiring reconfiguration', () => {
    const result: VersionCompatibilityResult = {
      preservedBindings: ['api-token'],
      missingRequirements: ['new-secret'],
      invalidatedBindings: ['old-secret'],
      requiredUserAction: true,
      resultingInstanceStatus: 'needs_reconfiguration',
    };
    expect(result.requiredUserAction).toBe(true);
    expect(result.missingRequirements).toContain('new-secret');
    expect(result.invalidatedBindings).toContain('old-secret');
  });
});

describe('SkillExecutionResult status alignment', () => {
  it('SkillExecutionResult.status covers all SkillModuleExecutionResult statuses', () => {
    // Every status that SkillModuleExecutionResult can produce must be representable
    // in SkillExecutionResult so that consumers can handle flow/agentic results.
    const moduleStatuses: SkillModuleExecutionResult['status'][] = [
      'completed', 'failed', 'timeout', 'paused', 'waiting_input', 'budget_exceeded',
    ];
    const publicStatuses: SkillExecutionResult['status'][] = [
      'completed', 'failed', 'timeout', 'paused', 'waiting_input', 'budget_exceeded',
    ];

    for (const status of moduleStatuses) {
      expect(publicStatuses).toContain(status);
    }
  });
});

describe('LlmUsageKind', () => {
  it('includes all kinds used by production and example skills', () => {
    // These kinds are used in os-loop-skills manifests and must remain valid
    const usedKinds: LlmUsageKind[] = [
      'classification',
      'generation',
      'extraction',
      'summarization',
      'analysis',
      'structured-output',
      'custom',
    ];
    expect(usedKinds).toHaveLength(7);
  });
});

describe('SkillConfigSchema', () => {
  it('is a record type for JSON schema', () => {
    const schema: SkillConfigSchema = {
      type: 'object',
      required: ['apiUrl'],
      properties: {
        apiUrl: { type: 'string' },
        maxRetries: { type: 'number' },
      },
    };
    expect(schema).toBeDefined();
    expect(schema.type).toBe('object');
  });
});
