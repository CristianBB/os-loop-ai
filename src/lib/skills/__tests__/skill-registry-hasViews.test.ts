import { describe, it, expect } from 'vitest';
import { createSkillRegistry } from '../skill-registry';
import type { SkillDefinition } from '@/types/skill-definition';
import type { SkillVersion } from '@/types/skill-version';
import type { SkillInstance } from '@/types/skill-instance';
import type { SkillManifest } from '@/types/skill-manifest';

function makeDefinition(overrides?: Partial<SkillDefinition>): SkillDefinition {
  return {
    id: '01942e8f-0000-7000-8000-000000000901' as any,
    workspaceId: 'default',
    slug: 'test-skill',
    displayName: 'Test Skill',
    description: 'A test skill',
    sourceType: 'local',
    lifecycleStatus: 'ready',
    latestVersionId: '01942e8f-0000-7000-8000-000000000902' as any,
    defaultInstanceId: '01942e8f-0000-7000-8000-000000000903' as any,
    tags: [],
    archivedAt: null,
    metadata: {},
    createdAt: '2026-01-01T00:00:00.000Z' as any,
    updatedAt: '2026-01-01T00:00:00.000Z' as any,
    ...overrides,
  };
}

function makeManifest(overrides?: Partial<SkillManifest>): SkillManifest {
  return {
    schemaVersion: '1.0.0',
    capabilities: ['test'],
    sandbox: { maxExecutionMs: 30000, allowedGlobals: [] },
    inputSchema: {},
    ...overrides,
  } as SkillManifest;
}

function makeVersion(overrides?: Partial<SkillVersion>): SkillVersion {
  return {
    id: '01942e8f-0000-7000-8000-000000000902' as any,
    workspaceId: 'default',
    skillDefinitionId: '01942e8f-0000-7000-8000-000000000901' as any,
    version: '1.0.0',
    status: 'ready',
    manifest: makeManifest(),
    moduleSource: 'export default {}',
    compiledModule: null,
    uiModuleSource: null,
    configSchema: null,
    secretRequirements: [],
    capabilitySummary: ['test'],
    changelog: null,
    compatibilityHash: 'abc',
    runtimeDependencies: [],
    requiredTools: [],
    docs: null,
    createdBy: 'user',
    metadata: {},
    createdAt: '2026-01-01T00:00:00.000Z' as any,
    updatedAt: '2026-01-01T00:00:00.000Z' as any,
    ...overrides,
  };
}

function makeInstance(overrides?: Partial<SkillInstance>): SkillInstance {
  return {
    id: '01942e8f-0000-7000-8000-000000000903' as any,
    workspaceId: 'default',
    skillDefinitionId: '01942e8f-0000-7000-8000-000000000901' as any,
    selectedVersionId: '01942e8f-0000-7000-8000-000000000902' as any,
    instanceKey: 'test-skill',
    displayName: 'Test Skill',
    purpose: null,
    status: 'ready',
    isDefault: true,
    configValues: {},
    lastValidationAt: null,
    lastUsedAt: null,
    archivedAt: null,
    metadata: {},
    createdAt: '2026-01-01T00:00:00.000Z' as any,
    updatedAt: '2026-01-01T00:00:00.000Z' as any,
    ...overrides,
  };
}

describe('SkillRegistry summaries() — hasViews and slug', () => {
  it('includes hasViews: true when version has views and uiModuleSource', () => {
    const registry = createSkillRegistry();
    const def = makeDefinition();
    const ver = makeVersion({
      manifest: makeManifest({
        views: [{ viewId: 'main', kind: 'panel', entryComponent: 'MainView', description: 'Main view' }],
      }),
      uiModuleSource: 'export function MainView() { return null; }',
    });
    const inst = makeInstance();

    registry.register(def, ver, inst);
    const result = registry.summaries();

    expect(result).toHaveLength(1);
    expect(result[0].hasViews).toBe(true);
  });

  it('includes hasViews: false when version has no views', () => {
    const registry = createSkillRegistry();
    const def = makeDefinition({ slug: 'no-views-skill' });
    const ver = makeVersion({ manifest: makeManifest({ views: undefined }) });
    const inst = makeInstance({ instanceKey: 'no-views-skill' });

    registry.register(def, ver, inst);
    const result = registry.summaries();

    expect(result).toHaveLength(1);
    expect(result[0].hasViews).toBe(false);
  });

  it('includes hasViews: false when version has views but null uiModuleSource', () => {
    const registry = createSkillRegistry();
    const def = makeDefinition({ slug: 'no-source-skill' });
    const ver = makeVersion({
      manifest: makeManifest({
        views: [{ viewId: 'main', kind: 'panel', entryComponent: 'MainView', description: 'Main view' }],
      }),
      uiModuleSource: null as any,
    });
    const inst = makeInstance({ instanceKey: 'no-source-skill' });

    registry.register(def, ver, inst);
    const result = registry.summaries();

    expect(result).toHaveLength(1);
    expect(result[0].hasViews).toBe(false);
  });

  it('includes slug field matching definition.slug', () => {
    const registry = createSkillRegistry();
    const def = makeDefinition({ slug: 'my-custom-slug' });
    const ver = makeVersion();
    const inst = makeInstance({ instanceKey: 'my-custom-slug' });

    registry.register(def, ver, inst);
    const result = registry.summaries();

    expect(result).toHaveLength(1);
    expect(result[0].slug).toBe('my-custom-slug');
  });
});
