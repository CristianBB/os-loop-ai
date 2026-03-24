import type { ToolManifest, UUIDv7 } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';

export interface SkillInstallDeps {
  install: (sourceRepositoryId: string, skillSlug: string) => Promise<{
    skillId: UUIDv7;
    version: string;
    sourceRepositoryId: string;
    sourceRepositoryUrl: string;
  }>;
}

export const SKILL_INSTALL_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-000000000205' as UUIDv7,
  name: 'skill_install',
  description: 'Install a skill from the marketplace by its source repository ID and skill slug.',
  version: '1.0.0',
  inputSchema: {
    type: 'object',
    properties: {
      sourceRepositoryId: { type: 'string', description: 'Source repository ID' },
      skillSlug: { type: 'string', description: 'Skill slug identifier' },
    },
    required: ['sourceRepositoryId', 'skillSlug'],
    additionalProperties: false,
  },
  outputSchema: {
    type: 'object',
    properties: {
      skillId: { type: 'string' },
      version: { type: 'string' },
      sourceRepositoryId: { type: 'string' },
      sourceRepositoryUrl: { type: 'string' },
    },
    required: ['skillId', 'version', 'sourceRepositoryId', 'sourceRepositoryUrl'],
  },
  permissions: [],
  requiredBindings: [],
  networkRequirements: [],
};

export function createSkillInstallHandler(deps: SkillInstallDeps): ToolHandler {
  return {
    manifest: SKILL_INSTALL_MANIFEST,
    async execute(args: Record<string, unknown>, _context: ToolExecutionContext): Promise<unknown> {
      const sourceRepositoryId = args.sourceRepositoryId as string;
      const skillSlug = args.skillSlug as string;
      return await deps.install(sourceRepositoryId, skillSlug);
    },
  };
}
