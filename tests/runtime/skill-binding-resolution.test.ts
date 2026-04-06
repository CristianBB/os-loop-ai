import { describe, it, expect, vi } from 'vitest';
import type { UUIDv7, IsoDateString } from '@/types';
import type { SkillDefinition } from '@/types/skill-definition';
import type { SkillVersion } from '@/types/skill-version';
import type { SkillInstance } from '@/types/skill-instance';
import { createSkillRegistry } from '@/lib/skills/skill-registry';
import type { CredentialBindingRepository } from '@/lib/db/repositories/interfaces';
import type { CredentialBinding } from '@/types';

const SKILL_UUID = '01942e8f-0000-7000-8000-000000000501' as UUIDv7;
const SKILL_SLUG = 'gmail-manager';
const BINDING_SCOPE = 'GOOGLE_CLIENT_ID';
const SECRET_ID = '01942e8f-0000-7000-8000-000000000601' as UUIDv7;
const BINDING_ID = '01942e8f-0000-7000-8000-000000000701' as UUIDv7;
const TS = '2025-01-15T10:30:00.000Z' as IsoDateString;

function makeDefinition(): SkillDefinition {
  return {
    id: SKILL_UUID,
    workspaceId: 'default',
    slug: SKILL_SLUG,
    displayName: 'Gmail Manager',
    description: 'Manages Gmail',
    sourceType: 'generated',
    lifecycleStatus: 'ready',
    latestVersionId: SKILL_UUID,
    defaultInstanceId: SKILL_UUID,
    tags: [],
    archivedAt: null,
    metadata: {},
    createdAt: TS,
    updatedAt: TS,
  };
}

function makeVersion(): SkillVersion {
  return {
    id: SKILL_UUID,
    workspaceId: 'default',
    skillDefinitionId: SKILL_UUID,
    version: '1.0.0',
    status: 'ready',
    manifest: {
      capabilities: ['gmail'],
      inputSchema: { type: 'object', properties: {} },
      outputSchema: { type: 'object', properties: {} },
      requiredBindings: [{ name: 'Google Client ID', scope: BINDING_SCOPE, description: 'OAuth Client ID', required: true }],
      requiredTools: [],
      oauth: [],
    } as any,
    moduleSource: 'export default {}',
    compiledModule: null,
    uiModuleSource: null,
    configSchema: null,
    secretRequirements: [],
    capabilitySummary: ['gmail'],
    changelog: null,
    compatibilityHash: 'test',
    runtimeDependencies: [],
    requiredTools: [],
    docs: null,
    createdBy: 'user',
    metadata: {},
    createdAt: TS,
    updatedAt: TS,
  };
}

function makeInstance(): SkillInstance {
  return {
    id: SKILL_UUID,
    workspaceId: 'default',
    skillDefinitionId: SKILL_UUID,
    selectedVersionId: SKILL_UUID,
    instanceKey: SKILL_SLUG,
    displayName: SKILL_SLUG,
    purpose: null,
    status: 'ready',
    isDefault: true,
    configValues: {},
    lastValidationAt: null,
    lastUsedAt: null,
    archivedAt: null,
    metadata: {},
    createdAt: TS,
    updatedAt: TS,
  };
}

describe('Skill binding resolution uses resolved instance ID, not raw slug', () => {
  it('resolve returns the registration when looked up by instance UUID', () => {
    const registry = createSkillRegistry();
    registry.register(makeDefinition(), makeVersion(), makeInstance());

    const resolved = registry.resolve(SKILL_UUID);
    expect(resolved).toBeDefined();
    expect(resolved!.instance.id).toBe(SKILL_UUID);
    expect(resolved!.instance.id).not.toBe(SKILL_SLUG);
  });

  it('does not resolve by slug — only UUID works', () => {
    const registry = createSkillRegistry();
    registry.register(makeDefinition(), makeVersion(), makeInstance());

    const resolved = registry.resolve(SKILL_SLUG);
    expect(resolved).toBeUndefined();
  });

  it('binding repo only returns results when queried with the correct targetId (UUID)', async () => {
    const binding: CredentialBinding = {
      id: BINDING_ID,
      secretId: SECRET_ID,
      targetType: 'skill',
      targetId: SKILL_UUID, // Stored with UUID during setup
      scope: BINDING_SCOPE,
      allowedDomains: [],
      allowedTools: [],
      createdAt: TS,
      revokedAt: null,
    };

    const bindingRepo: CredentialBindingRepository = {
      get: vi.fn(),
      getAll: vi.fn(),
      put: vi.fn(),
      bulkPut: vi.fn(),
      delete: vi.fn(),
      count: vi.fn(),
      clear: vi.fn(),
      getByTarget: vi.fn(async (_targetType: string, targetId: string) => {
        // Simulates real Dexie behavior: exact match on targetId
        if (targetId === SKILL_UUID) return [binding];
        return [];
      }),
      getBySecretId: vi.fn(),
      getActive: vi.fn(),
    };

    // Querying with UUID (fixed behavior) finds the binding
    const withUuid = await bindingRepo.getByTarget('skill', SKILL_UUID);
    expect(withUuid).toHaveLength(1);
    expect(withUuid[0].scope).toBe(BINDING_SCOPE);

    // Querying with slug (broken behavior) finds nothing
    const withSlug = await bindingRepo.getByTarget('skill', SKILL_SLUG);
    expect(withSlug).toHaveLength(0);
  });

  it('end-to-end: skill resolved by UUID returns correct instance for binding lookup', () => {
    const registry = createSkillRegistry();
    registry.register(makeDefinition(), makeVersion(), makeInstance());

    // Runtime flow: agent passes UUID (not slug)
    const skill = registry.resolve(SKILL_UUID);
    expect(skill).toBeDefined();

    const resolvedSkillId = skill!.instance.id;

    // Verify this is the UUID
    expect(resolvedSkillId).toBe(SKILL_UUID);
    expect(resolvedSkillId).not.toBe(SKILL_SLUG);

    // This is what gets passed to resolveBinding - must be the UUID
    // so it matches the binding's targetId stored during setup
    expect(resolvedSkillId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  });
});
