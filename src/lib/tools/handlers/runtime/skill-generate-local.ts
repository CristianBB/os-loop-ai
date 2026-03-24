import type { ToolManifest, UUIDv7 } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';

export interface SkillGenerateLocalDeps {
  generate: (description: string, constraints: string[]) => Promise<{ skillId: UUIDv7; skillName: string }>;
}

export const SKILL_GENERATE_LOCAL_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-000000000206' as UUIDv7,
  name: 'skill_generate_local',
  description: 'Generate a new local skill from a description. Only use after marketplace_search returns no results.',
  version: '1.0.0',
  inputSchema: {
    type: 'object',
    properties: {
      description: { type: 'string', description: 'Description of the skill to generate' },
      constraints: { type: 'array', items: { type: 'string' }, description: 'Constraints for the generated skill' },
    },
    required: ['description', 'constraints'],
    additionalProperties: false,
  },
  outputSchema: {
    type: 'object',
    properties: {
      skillId: { type: 'string' },
      skillName: { type: 'string' },
    },
    required: ['skillId', 'skillName'],
  },
  permissions: [],
  requiredBindings: [],
  networkRequirements: [],
};

export function createSkillGenerateLocalHandler(deps: SkillGenerateLocalDeps): ToolHandler {
  return {
    manifest: SKILL_GENERATE_LOCAL_MANIFEST,
    async execute(args: Record<string, unknown>, _context: ToolExecutionContext): Promise<unknown> {
      const description = args.description as string;
      const constraints = (args.constraints as string[]) ?? [];
      return await deps.generate(description, constraints);
    },
  };
}
