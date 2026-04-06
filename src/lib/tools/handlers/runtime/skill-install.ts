import type { ToolManifest, UUIDv7 } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';

export interface SkillInstallDeps {
  install: (sourceRepositoryId: string, skillSlug: string) => Promise<{
    skillId: UUIDv7;
    version: string;
    sourceRepositoryId: string;
    sourceRepositoryUrl: string;
    slug: string;
    name: string;
    hasViews: boolean;
    workspaceSupport: string;
    executionMode: string;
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
      slug: { type: 'string', description: 'Skill slug for navigation' },
      name: { type: 'string', description: 'Display name of the installed skill' },
      hasViews: { type: 'boolean', description: 'Whether the skill provides a dedicated UI' },
      workspaceSupport: { type: 'string', description: 'Workspace support level: none, optional, or required' },
      executionMode: { type: 'string', description: 'Execution mode: declarative, flow, or agentic' },
    },
    required: ['skillId', 'version', 'sourceRepositoryId', 'sourceRepositoryUrl', 'slug', 'name', 'hasViews', 'workspaceSupport', 'executionMode'],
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
