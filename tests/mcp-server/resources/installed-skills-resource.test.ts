import { describe, it, expect, beforeEach } from 'vitest';
import { createInstalledSkillsResource } from '@/lib/mcp-server/resources/installed-skills-resource';
import {
  resetMcpServerIdCounter,
  makeMockSkillRegistry,
  makeMockSkillRegistration,
} from '../mcp-server-test-helpers';

describe('createInstalledSkillsResource', () => {
  beforeEach(() => {
    resetMcpServerIdCounter();
  });

  it('has correct URI and metadata', () => {
    const resource = createInstalledSkillsResource({ skillRegistry: makeMockSkillRegistry() });
    expect(resource.uri).toBe('skills://installed');
    expect(resource.mimeType).toBe('application/json');
  });

  it('returns installed skill summaries', async () => {
    const reg = makeMockSkillRegistration({ slug: 'weather-skill', description: 'Get weather' });
    const skillRegistry = makeMockSkillRegistry([reg]);

    const resource = createInstalledSkillsResource({ skillRegistry });
    const result = await resource.handler();

    expect(result.contents).toHaveLength(1);
    expect(result.contents[0].uri).toBe('skills://installed');

    const parsed = JSON.parse(result.contents[0].text);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].name).toBe('weather-skill');
    expect(parsed[0].description).toBe('Get weather');
  });

  it('returns empty array when no skills installed', async () => {
    const skillRegistry = makeMockSkillRegistry([]);

    const resource = createInstalledSkillsResource({ skillRegistry });
    const result = await resource.handler();
    const parsed = JSON.parse(result.contents[0].text);

    expect(parsed).toEqual([]);
  });
});
