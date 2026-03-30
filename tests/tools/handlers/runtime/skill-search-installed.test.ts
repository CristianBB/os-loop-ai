import { describe, it, expect } from 'vitest';
import {
  createSkillSearchInstalledHandler,
  SKILL_SEARCH_INSTALLED_MANIFEST,
} from '@/lib/tools/handlers/runtime/skill-search-installed';
import { validateAgainstSchema } from '@/lib/tools/validate-schema';
import { validateManifest } from '@/lib/tools/validate-manifest';
import type { UUIDv7 } from '@/types';

const context = {
  runId: '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7,
  executionId: '01942e8f-8e3a-7000-8000-000000000002' as UUIDv7,
  policySet: null,
};

describe('skill_search_installed tool', () => {
  it('has a valid manifest', () => {
    const result = validateManifest(SKILL_SEARCH_INSTALLED_MANIFEST);
    expect(result.valid).toBe(true);
  });

  it('requires no permissions', () => {
    expect(SKILL_SEARCH_INSTALLED_MANIFEST.permissions).toHaveLength(0);
    expect(SKILL_SEARCH_INSTALLED_MANIFEST.networkRequirements).toHaveLength(0);
  });

  it('returns empty skills array for no matches', async () => {
    const handler = createSkillSearchInstalledHandler({
      search: async () => ({ skills: [] }),
    });
    const result = (await handler.execute({ query: 'nonexistent' }, context)) as { skills: unknown[] };
    expect(result.skills).toEqual([]);
  });

  it('returns skills with correct shape including inputSchema and score', async () => {
    const schema = { type: 'object', properties: { action: { type: 'string' } } };
    const handler = createSkillSearchInstalledHandler({
      search: async () => ({
        skills: [
          { id: 'skill-1', name: 'gmail', slug: 'gmail', description: 'Email', capabilities: ['email'], inputSchema: schema, hasViews: false, workspaceSupport: 'none', executionMode: 'declarative', bridgeRequirement: 'never', score: 0.95 },
        ],
      }),
    });
    const result = (await handler.execute({ query: 'email' }, context)) as {
      skills: Array<{ id: string; name: string; description: string; capabilities: string[]; inputSchema: Record<string, unknown>; score: number }>;
    };
    expect(result.skills).toHaveLength(1);
    expect(result.skills[0].id).toBe('skill-1');
    expect(result.skills[0].inputSchema).toEqual(schema);
    expect(result.skills[0].score).toBe(0.95);
  });

  it('output validates against outputSchema', async () => {
    const handler = createSkillSearchInstalledHandler({
      search: async () => ({
        skills: [
          { id: 'skill-1', name: 'Test', slug: 'test', description: 'A test skill', capabilities: ['test'], inputSchema: {}, hasViews: false, workspaceSupport: 'none', executionMode: 'declarative', bridgeRequirement: 'never', score: 0.8 },
        ],
      }),
    });
    const result = await handler.execute({ query: 'test' }, context);
    const validation = validateAgainstSchema(result, SKILL_SEARCH_INSTALLED_MANIFEST.outputSchema);
    expect(validation.valid).toBe(true);
  });

  it('output validates against outputSchema when empty', async () => {
    const handler = createSkillSearchInstalledHandler({
      search: async () => ({ skills: [] }),
    });
    const result = await handler.execute({ query: 'nothing' }, context);
    const validation = validateAgainstSchema(result, SKILL_SEARCH_INSTALLED_MANIFEST.outputSchema);
    expect(validation.valid).toBe(true);
  });

  it('passes query and limit to search dependency', async () => {
    let capturedQuery = '';
    let capturedLimit = 0;
    const handler = createSkillSearchInstalledHandler({
      search: async (query, limit) => {
        capturedQuery = query;
        capturedLimit = limit;
        return { skills: [] };
      },
    });
    await handler.execute({ query: 'email', limit: 10 }, context);
    expect(capturedQuery).toBe('email');
    expect(capturedLimit).toBe(10);
  });

  it('defaults limit to 5 when not provided', async () => {
    let capturedLimit = 0;
    const handler = createSkillSearchInstalledHandler({
      search: async (_query, limit) => {
        capturedLimit = limit;
        return { skills: [] };
      },
    });
    await handler.execute({ query: 'email' }, context);
    expect(capturedLimit).toBe(5);
  });
});
