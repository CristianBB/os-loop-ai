import { describe, it, expect, beforeEach } from 'vitest';
import { createToolRegistry } from '@/lib/tools/tool-registry';
import { makeToolManifest, makeStubToolHandler, resetToolIdCounter } from './tools-test-helpers';

describe('ToolRegistry', () => {
  beforeEach(() => {
    resetToolIdCounter();
  });

  it('registers and resolves a tool by ID', () => {
    const registry = createToolRegistry();
    const handler = makeStubToolHandler();
    registry.register(handler);

    const resolved = registry.resolve(handler.manifest.id);
    expect(resolved).toBeDefined();
    expect(resolved!.manifest.name).toBe('test_tool');
    expect(resolved!.handler).toBe(handler);
  });

  it('resolves a tool by name', () => {
    const registry = createToolRegistry();
    const handler = makeStubToolHandler();
    registry.register(handler);

    const resolved = registry.resolveByName('test_tool');
    expect(resolved).toBeDefined();
    expect(resolved!.manifest.id).toBe(handler.manifest.id);
  });

  it('returns undefined for unknown ID', () => {
    const registry = createToolRegistry();
    expect(registry.resolve('nonexistent')).toBeUndefined();
  });

  it('returns undefined for unknown name', () => {
    const registry = createToolRegistry();
    expect(registry.resolveByName('nonexistent')).toBeUndefined();
  });

  it('lists all registered tools', () => {
    const registry = createToolRegistry();
    const h1 = makeStubToolHandler(makeToolManifest({ name: 'tool_a' }));
    const h2 = makeStubToolHandler(makeToolManifest({ name: 'tool_b' }));
    registry.register(h1);
    registry.register(h2);

    const list = registry.list();
    expect(list).toHaveLength(2);
    expect(list.map((r) => r.manifest.name).sort()).toEqual(['tool_a', 'tool_b']);
  });

  it('returns summaries for planner context', () => {
    const registry = createToolRegistry();
    const manifest = makeToolManifest({ name: 'my_tool', description: 'Does things' });
    registry.register(makeStubToolHandler(manifest));

    const summaries = registry.summaries();
    expect(summaries).toHaveLength(1);
    expect(summaries[0]).toEqual({
      id: manifest.id,
      name: 'my_tool',
      description: 'Does things',
    });
  });

  it('throws on duplicate name registration', () => {
    const registry = createToolRegistry();
    const h1 = makeStubToolHandler(makeToolManifest({ name: 'dup_tool' }));
    const h2 = makeStubToolHandler(makeToolManifest({ name: 'dup_tool' }));
    registry.register(h1);

    expect(() => registry.register(h2)).toThrow(/already registered/i);
  });

  it('throws when registering handler with invalid manifest', () => {
    const registry = createToolRegistry();
    const badManifest = makeToolManifest({ name: '' });
    const handler = makeStubToolHandler(badManifest);

    expect(() => registry.register(handler)).toThrow();
  });
});
