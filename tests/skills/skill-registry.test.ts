import { describe, it, expect, beforeEach } from 'vitest';
import { createSkillRegistry } from '@/lib/skills/skill-registry';
import type { SkillRegistry } from '@/lib/skills/skill-registry';
import { makeSkillPackage, resetSkillIdCounter } from './skill-test-helpers';

describe('SkillRegistry', () => {
  let registry: SkillRegistry;

  beforeEach(() => {
    resetSkillIdCounter();
    registry = createSkillRegistry();
  });

  it('registers and resolves by ID', () => {
    const pkg = makeSkillPackage({ lifecycleState: 'ready' });
    registry.register(pkg);
    const resolved = registry.resolve(pkg.id);
    expect(resolved).toBeDefined();
    expect(resolved!.package.name).toBe(pkg.name);
  });

  it('resolves by name', () => {
    const pkg = makeSkillPackage({ name: 'my_skill', lifecycleState: 'ready' });
    registry.register(pkg);
    const resolved = registry.resolveByName('my_skill');
    expect(resolved).toBeDefined();
    expect(resolved!.package.id).toBe(pkg.id);
  });

  it('resolves by capability returns matching skills', () => {
    const pkg1 = makeSkillPackage({ name: 'skill_a', lifecycleState: 'installed', manifest: { capabilities: ['search'], requiredBindings: [], permissions: [], inputSchema: { type: 'object' }, outputSchema: { type: 'object' }, compatibilityRequirements: [] } });
    const pkg2 = makeSkillPackage({ name: 'skill_b', lifecycleState: 'installed', manifest: { capabilities: ['summarize'], requiredBindings: [], permissions: [], inputSchema: { type: 'object' }, outputSchema: { type: 'object' }, compatibilityRequirements: [] } });
    registry.register(pkg1);
    registry.register(pkg2);
    const results = registry.resolveByCapability('search');
    expect(results).toHaveLength(1);
    expect(results[0].package.name).toBe('skill_a');
  });

  it('resolveByCapability returns empty for no match', () => {
    const pkg = makeSkillPackage({ lifecycleState: 'ready' });
    registry.register(pkg);
    const results = registry.resolveByCapability('nonexistent');
    expect(results).toHaveLength(0);
  });

  it('returns undefined for unknown ID', () => {
    expect(registry.resolve('nonexistent')).toBeUndefined();
  });

  it('returns undefined for unknown name', () => {
    expect(registry.resolveByName('nonexistent')).toBeUndefined();
  });

  it('lists all registered skills', () => {
    const pkg1 = makeSkillPackage({ name: 'a', lifecycleState: 'ready' });
    const pkg2 = makeSkillPackage({ name: 'b', lifecycleState: 'installed' });
    registry.register(pkg1);
    registry.register(pkg2);
    expect(registry.list()).toHaveLength(2);
  });

  it('returns summaries matching PlannerContext shape', () => {
    const pkg = makeSkillPackage({ name: 'my_skill', description: 'Does stuff', lifecycleState: 'ready' });
    registry.register(pkg);
    const summaries = registry.summaries();
    expect(summaries).toHaveLength(1);
    expect(summaries[0]).toEqual({
      id: pkg.id,
      name: 'my_skill',
      description: 'Does stuff',
      capabilities: pkg.manifest.capabilities,
    });
  });

  it('throws on duplicate name', () => {
    const pkg1 = makeSkillPackage({ name: 'dup', lifecycleState: 'ready' });
    const pkg2 = makeSkillPackage({ name: 'dup', lifecycleState: 'ready' });
    registry.register(pkg1);
    expect(() => registry.register(pkg2)).toThrow(/already registered/i);
  });

  it('rejects registration of disabled skill', () => {
    const pkg = makeSkillPackage({ lifecycleState: 'disabled' });
    expect(() => registry.register(pkg)).toThrow(/cannot register/i);
  });

  it('rejects registration of draft skill', () => {
    const pkg = makeSkillPackage({ lifecycleState: 'draft' });
    expect(() => registry.register(pkg)).toThrow(/cannot register/i);
  });

  it('unregisters a skill', () => {
    const pkg = makeSkillPackage({ lifecycleState: 'ready' });
    registry.register(pkg);
    registry.unregister(pkg.id);
    expect(registry.resolve(pkg.id)).toBeUndefined();
  });

  it('unregistered skill is no longer resolvable by name or capability', () => {
    const pkg = makeSkillPackage({ name: 'removable', lifecycleState: 'ready' });
    registry.register(pkg);
    registry.unregister(pkg.id);
    expect(registry.resolveByName('removable')).toBeUndefined();
    expect(registry.resolveByCapability('test-capability')).toHaveLength(0);
  });
});
