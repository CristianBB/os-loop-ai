import { describe, it, expect, beforeEach } from 'vitest';
import { createSkillRegistry } from '@/lib/skills/skill-registry';
import type { SkillRegistry } from '@/lib/skills/skill-registry';
import type { SkillDefinition } from '@/types/skill-definition';
import type { SkillVersion } from '@/types/skill-version';
import type { SkillInstance } from '@/types/skill-instance';
import type { IsoDateString, UUIDv7, SkillManifest } from '@/types';
import { makeSkillPackage, makeSkillManifest, resetSkillIdCounter } from './skill-test-helpers';

let counter = 0;
function idGen(): UUIDv7 {
  counter++;
  return `01942e8f-8e3a-7000-8000-${String(counter).padStart(12, '0')}` as UUIDv7;
}
const ts = '2025-01-15T10:30:00.000Z' as IsoDateString;

const fullManifest: SkillManifest = {
  schemaVersion: '2.0',
  capabilities: ['test-capability'],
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

function makeDefinition(overrides: Partial<SkillDefinition> = {}): SkillDefinition {
  return {
    id: idGen(),
    workspaceId: 'default',
    slug: 'test-skill',
    displayName: 'Test Skill',
    description: 'A test skill',
    sourceType: 'local',
    lifecycleStatus: 'ready',
    latestVersionId: null,
    defaultInstanceId: null,
    tags: [],
    archivedAt: null,
    metadata: {},
    createdAt: ts,
    updatedAt: ts,
    ...overrides,
  };
}

function makeVersion(defId: UUIDv7, overrides: Partial<SkillVersion> = {}): SkillVersion {
  return {
    id: idGen(),
    workspaceId: 'default',
    skillDefinitionId: defId,
    version: '1.0.0',
    status: 'ready',
    manifest: fullManifest,
    moduleSource: 'export async function execute() { return {}; }',
    compiledModule: null,
    uiModuleSource: null,
    configSchema: null,
    secretRequirements: [],
    capabilitySummary: ['test-capability'],
    changelog: null,
    compatibilityHash: 'empty',
    runtimeDependencies: [],
    requiredTools: [],
    docs: null,
    createdBy: 'user',
    metadata: {},
    createdAt: ts,
    updatedAt: ts,
    ...overrides,
  };
}

function makeInstance(defId: UUIDv7, verId: UUIDv7, overrides: Partial<SkillInstance> = {}): SkillInstance {
  return {
    id: idGen(),
    workspaceId: 'default',
    skillDefinitionId: defId,
    selectedVersionId: verId,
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
    createdAt: ts,
    updatedAt: ts,
    ...overrides,
  };
}

function makeTriple(slug: string, overrides?: { capabilities?: string[] }) {
  const def = makeDefinition({ slug, displayName: slug });
  const manifest = overrides?.capabilities
    ? { ...fullManifest, capabilities: overrides.capabilities }
    : fullManifest;
  const ver = makeVersion(def.id, { manifest });
  const inst = makeInstance(def.id, ver.id, { instanceKey: slug, displayName: slug });
  return { def, ver, inst };
}

describe('SkillRegistry', () => {
  let registry: SkillRegistry;

  beforeEach(() => {
    counter = 0;
    resetSkillIdCounter();
    registry = createSkillRegistry();
  });

  describe('new API (definition/version/instance)', () => {
    it('registers and resolves by instance ID', () => {
      const { def, ver, inst } = makeTriple('my-skill');
      registry.register(def, ver, inst);
      const resolved = registry.resolve(inst.id);
      expect(resolved).toBeDefined();
      expect(resolved!.definition.slug).toBe('my-skill');
      expect(resolved!.version.version).toBe('1.0.0');
      expect(resolved!.instance.instanceKey).toBe('my-skill');
    });

    it('resolves by slug', () => {
      const { def, ver, inst } = makeTriple('my-skill');
      registry.register(def, ver, inst);
      const resolved = registry.resolveBySlug('my-skill');
      expect(resolved).toBeDefined();
      expect(resolved!.instance.id).toBe(inst.id);
    });

    it('resolves by capability', () => {
      const { def: d1, ver: v1, inst: i1 } = makeTriple('skill-a', { capabilities: ['search'] });
      const { def: d2, ver: v2, inst: i2 } = makeTriple('skill-b', { capabilities: ['summarize'] });
      registry.register(d1, v1, i1);
      registry.register(d2, v2, i2);
      const results = registry.resolveByCapability('search');
      expect(results).toHaveLength(1);
      expect(results[0].definition.slug).toBe('skill-a');
    });

    it('returns empty for unknown capability', () => {
      const { def, ver, inst } = makeTriple('my-skill');
      registry.register(def, ver, inst);
      expect(registry.resolveByCapability('nonexistent')).toHaveLength(0);
    });

    it('returns undefined for unknown ID', () => {
      expect(registry.resolve('nonexistent')).toBeUndefined();
    });

    it('returns undefined for unknown slug', () => {
      expect(registry.resolveBySlug('nonexistent')).toBeUndefined();
    });

    it('resolveFlexible finds by ID', () => {
      const { def, ver, inst } = makeTriple('my-skill');
      registry.register(def, ver, inst);
      const resolved = registry.resolveFlexible(inst.id);
      expect(resolved).toBeDefined();
      expect(resolved!.definition.slug).toBe('my-skill');
    });

    it('resolveFlexible finds by slug when ID does not match', () => {
      const { def, ver, inst } = makeTriple('my-skill');
      registry.register(def, ver, inst);
      const resolved = registry.resolveFlexible('my-skill');
      expect(resolved).toBeDefined();
      expect(resolved!.instance.id).toBe(inst.id);
    });

    it('resolveFlexible returns undefined for unknown input', () => {
      expect(registry.resolveFlexible('nonexistent')).toBeUndefined();
    });

    it('lists all registered skills', () => {
      const { def: d1, ver: v1, inst: i1 } = makeTriple('skill-a');
      const { def: d2, ver: v2, inst: i2 } = makeTriple('skill-b');
      registry.register(d1, v1, i1);
      registry.register(d2, v2, i2);
      expect(registry.list()).toHaveLength(2);
    });

    it('returns summaries', () => {
      const { def, ver, inst } = makeTriple('my-skill');
      registry.register(def, ver, inst);
      const sums = registry.summaries();
      expect(sums).toHaveLength(1);
      expect(sums[0]).toEqual({
        id: def.id,
        name: 'my-skill',
        slug: 'my-skill',
        description: def.description,
        capabilities: ['test-capability'],
        inputSchema: {},
        hasViews: false,
        workspaceSupport: 'none',
        executionMode: 'declarative',
        supportsBackgroundExecution: false,
        supportsRoleBasedExecution: false,
        bridgeRequirement: 'never',
      });
    });

    it('returns supportsBackgroundExecution and supportsRoleBasedExecution from agentic config', () => {
      const def = makeDefinition({ slug: 'agentic-skill' });
      const ver = makeVersion(def.id, {
        manifest: {
          ...fullManifest,
          executionMode: 'agentic',
          workspaceSupport: 'required',
          agenticConfig: {
            enabled: true,
            requiresWorkspace: true,
            supportsBackgroundExecution: true,
            supportsRoleBasedExecution: true,
            maxStepsPerRun: 100,
            defaultStepBudget: 50,
          },
        },
      });
      const inst = makeInstance(def.id, ver.id, { instanceKey: 'agentic-skill', displayName: 'Agentic Skill' });
      registry.register(def, ver, inst);
      const sums = registry.summaries();
      expect(sums[0].executionMode).toBe('agentic');
      expect(sums[0].supportsBackgroundExecution).toBe(true);
      expect(sums[0].supportsRoleBasedExecution).toBe(true);
    });

    it('defaults supportsBackgroundExecution and supportsRoleBasedExecution to false for declarative skills', () => {
      const { def, ver, inst } = makeTriple('declarative-skill');
      registry.register(def, ver, inst);
      const sums = registry.summaries();
      expect(sums[0].supportsBackgroundExecution).toBe(false);
      expect(sums[0].supportsRoleBasedExecution).toBe(false);
    });

    it('returns bridgeRequirement from manifest', () => {
      const def = makeDefinition({ slug: 'bridge-skill' });
      const ver = makeVersion(def.id, {
        manifest: { ...fullManifest, bridgeRequirement: 'required' },
      });
      const inst = makeInstance(def.id, ver.id, { instanceKey: 'bridge-skill', displayName: 'Bridge Skill' });
      registry.register(def, ver, inst);
      const sums = registry.summaries();
      expect(sums[0].bridgeRequirement).toBe('required');
    });

    it('defaults bridgeRequirement to never when manifest omits it', () => {
      const { def, ver, inst } = makeTriple('no-bridge-skill');
      registry.register(def, ver, inst);
      const sums = registry.summaries();
      expect(sums[0].bridgeRequirement).toBe('never');
    });

    it('returns workspaceSupport in summaries when manifest declares it', () => {
      const def = makeDefinition({ slug: 'ws-skill' });
      const ver = makeVersion(def.id, {
        manifest: { ...fullManifest, workspaceSupport: 'required', workspaceSchemaVersion: '1.0.0' },
      });
      const inst = makeInstance(def.id, ver.id, { instanceKey: 'ws-skill', displayName: 'WS Skill' });
      registry.register(def, ver, inst);
      const sums = registry.summaries();
      expect(sums[0].workspaceSupport).toBe('required');
    });

    it('defaults workspaceSupport to none when manifest omits it', () => {
      const { def, ver, inst } = makeTriple('no-ws-skill');
      registry.register(def, ver, inst);
      const sums = registry.summaries();
      expect(sums[0].workspaceSupport).toBe('none');
    });

    it('throws on duplicate slug', () => {
      const { def: d1, ver: v1, inst: i1 } = makeTriple('dup');
      const { def: d2, ver: v2, inst: i2 } = makeTriple('dup');
      registry.register(d1, v1, i1);
      expect(() => registry.register(d2, v2, i2)).toThrow(/already registered/i);
    });

    it('rejects non-ready instance', () => {
      const def = makeDefinition({ slug: 'draft-skill' });
      const ver = makeVersion(def.id);
      const inst = makeInstance(def.id, ver.id, { status: 'draft' });
      expect(() => registry.register(def, ver, inst)).toThrow(/cannot register/i);
    });

    it('unregisters a skill', () => {
      const { def, ver, inst } = makeTriple('removable');
      registry.register(def, ver, inst);
      registry.unregister(inst.id);
      expect(registry.resolve(inst.id)).toBeUndefined();
      expect(registry.resolveBySlug('removable')).toBeUndefined();
      expect(registry.resolveByCapability('test-capability')).toHaveLength(0);
    });
  });

  describe('legacy API (backward compatibility)', () => {
    it('registers and resolves by ID via registerLegacy', () => {
      const pkg = makeSkillPackage({ lifecycleState: 'ready' });
      registry.registerLegacy(pkg);
      const resolved = registry.resolve(pkg.id);
      expect(resolved).toBeDefined();
      expect(resolved!.package.name).toBe(pkg.name);
    });

    it('resolves by name via registerLegacy', () => {
      const pkg = makeSkillPackage({ name: 'my_skill', lifecycleState: 'ready' });
      registry.registerLegacy(pkg);
      const resolved = registry.resolveByName('my_skill');
      expect(resolved).toBeDefined();
      expect(resolved!.package.id).toBe(pkg.id);
    });

    it('rejects draft via registerLegacy', () => {
      const pkg = makeSkillPackage({ lifecycleState: 'draft' });
      expect(() => registry.registerLegacy(pkg)).toThrow(/cannot register/i);
    });

    it('rejects disabled via registerLegacy', () => {
      const pkg = makeSkillPackage({ lifecycleState: 'disabled' });
      expect(() => registry.registerLegacy(pkg)).toThrow(/cannot register/i);
    });

    it('throws on duplicate name via registerLegacy', () => {
      const pkg1 = makeSkillPackage({ name: 'dup', lifecycleState: 'ready' });
      const pkg2 = makeSkillPackage({ name: 'dup', lifecycleState: 'ready' });
      registry.registerLegacy(pkg1);
      expect(() => registry.registerLegacy(pkg2)).toThrow(/already registered/i);
    });

    it('unregisters legacy-registered skill', () => {
      const pkg = makeSkillPackage({ lifecycleState: 'ready' });
      registry.registerLegacy(pkg);
      registry.unregister(pkg.id);
      expect(registry.resolve(pkg.id)).toBeUndefined();
    });
  });
});
