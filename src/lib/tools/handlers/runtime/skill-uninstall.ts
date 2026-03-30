import type { ToolManifest, UUIDv7 } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';

export interface SkillUninstallDeps {
  uninstall: (skillId: string) => Promise<{ skillId: string; name: string; status: string }>;
}

export const SKILL_UNINSTALL_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-000000000214' as UUIDv7,
  name: 'skill_uninstall',
  description:
    'Uninstall (disable) an installed skill by its ID. This action requires user approval.',
  version: '1.0.0',
  inputSchema: {
    type: 'object',
    properties: {
      skillId: {
        type: 'string',
        description: 'The ID of the skill to uninstall',
      },
    },
    required: ['skillId'],
    additionalProperties: false,
  },
  outputSchema: {
    type: 'object',
    properties: {
      skillId: { type: 'string' },
      name: { type: 'string' },
      status: { type: 'string' },
    },
    required: ['skillId', 'name', 'status'],
  },
  permissions: [],
  requiredBindings: [],
  networkRequirements: [],
};

export function createSkillUninstallHandler(deps: SkillUninstallDeps): ToolHandler {
  return {
    manifest: SKILL_UNINSTALL_MANIFEST,
    async execute(args: Record<string, unknown>, _context: ToolExecutionContext): Promise<unknown> {
      const skillId = args.skillId as string;
      return await deps.uninstall(skillId);
    },
  };
}
