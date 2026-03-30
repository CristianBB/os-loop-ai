import { describe, it, expect } from 'vitest';
import {
  createSkillListInstalledHandler,
  SKILL_LIST_INSTALLED_MANIFEST,
} from '@/lib/tools/handlers/runtime/skill-list-installed';
import { validateAgainstSchema } from '@/lib/tools/validate-schema';
import { validateManifest } from '@/lib/tools/validate-manifest';
import type { UUIDv7 } from '@/types';

const context = {
  runId: '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7,
  executionId: '01942e8f-8e3a-7000-8000-000000000002' as UUIDv7,
  policySet: null,
};

describe('skill_list_installed tool', () => {
  it('has a valid manifest', () => {
    const result = validateManifest(SKILL_LIST_INSTALLED_MANIFEST);
    expect(result.valid).toBe(true);
  });

  it('requires no permissions', () => {
    expect(SKILL_LIST_INSTALLED_MANIFEST.permissions).toHaveLength(0);
    expect(SKILL_LIST_INSTALLED_MANIFEST.networkRequirements).toHaveLength(0);
  });

  it('returns empty skills array when none installed', async () => {
    const handler = createSkillListInstalledHandler({
      listInstalled: async () => [],
    });
    const result = (await handler.execute({}, context)) as { skills: unknown[] };
    expect(result.skills).toEqual([]);
  });

  it('returns installed skills with correct shape', async () => {
    const installed = [
      { id: 'skill-1', name: 'Web Search', slug: 'web-search', description: 'Search the web', capabilities: ['search'], inputSchema: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] }, hasViews: false, workspaceSupport: 'none', executionMode: 'declarative', bridgeRequirement: 'never' },
      { id: 'skill-2', name: 'Code Review', slug: 'code-review', description: 'Review code', capabilities: ['review', 'lint'], inputSchema: { type: 'object', properties: { code: { type: 'string' } }, required: ['code'] }, hasViews: false, workspaceSupport: 'none', executionMode: 'declarative', bridgeRequirement: 'never' },
    ];
    const handler = createSkillListInstalledHandler({
      listInstalled: async () => installed,
    });
    const result = (await handler.execute({}, context)) as { skills: typeof installed };
    expect(result.skills).toHaveLength(2);
    expect(result.skills[0].name).toBe('Web Search');
    expect(result.skills[1].capabilities).toEqual(['review', 'lint']);
  });

  it('output validates against outputSchema', async () => {
    const handler = createSkillListInstalledHandler({
      listInstalled: async () => [
        { id: 'skill-1', name: 'Test', slug: 'test', description: 'A test skill', capabilities: ['test'], inputSchema: {}, hasViews: false, workspaceSupport: 'none', executionMode: 'declarative', bridgeRequirement: 'never' },
      ],
    });
    const result = await handler.execute({}, context);
    const validation = validateAgainstSchema(result, SKILL_LIST_INSTALLED_MANIFEST.outputSchema);
    expect(validation.valid).toBe(true);
  });

  it('includes inputSchema for each skill', async () => {
    const schema = { type: 'object', properties: { action: { type: 'string', enum: ['list', 'get'] } }, required: ['action'] };
    const handler = createSkillListInstalledHandler({
      listInstalled: async () => [
        { id: 'skill-1', name: 'gmail', slug: 'gmail', description: 'Gmail skill', capabilities: ['email'], inputSchema: schema, hasViews: false, workspaceSupport: 'none', executionMode: 'declarative', bridgeRequirement: 'never' },
      ],
    });
    const result = (await handler.execute({}, context)) as { skills: Array<{ inputSchema: Record<string, unknown> }> };
    expect(result.skills[0].inputSchema).toEqual(schema);
  });

  it('output validates against outputSchema when empty', async () => {
    const handler = createSkillListInstalledHandler({
      listInstalled: async () => [],
    });
    const result = await handler.execute({}, context);
    const validation = validateAgainstSchema(result, SKILL_LIST_INSTALLED_MANIFEST.outputSchema);
    expect(validation.valid).toBe(true);
  });
});
