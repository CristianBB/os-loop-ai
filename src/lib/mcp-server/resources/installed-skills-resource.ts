import type { McpServerResourceDefinition } from '../core/mcp-server-types';
import type { SkillRegistry } from '@/lib/skills/skill-registry';

export interface InstalledSkillsResourceDeps {
  skillRegistry: SkillRegistry;
}

export function createInstalledSkillsResource(deps: InstalledSkillsResourceDeps): McpServerResourceDefinition {
  return {
    uri: 'skills://installed',
    name: 'Installed Skills',
    description: 'List of all installed skills in OS Loop AI',
    mimeType: 'application/json',
    async handler() {
      const summaries = deps.skillRegistry.summaries();

      return {
        contents: [{
          uri: 'skills://installed',
          mimeType: 'application/json',
          text: JSON.stringify(summaries),
        }],
      };
    },
  };
}
