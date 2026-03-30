import type { ToolManifest, UUIDv7 } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';

export interface SkillUpdateLocalDeps {
  update: (skillId: string, changes: Record<string, unknown>) => Promise<{ skillId: string; newVersion: string }>;
}

export const SKILL_UPDATE_LOCAL_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-000000000207' as UUIDv7,
  name: 'skill_update_local',
  description: 'Update an existing local skill with changes.',
  version: '1.0.0',
  inputSchema: {
    type: 'object',
    properties: {
      skillId: { type: 'string', description: 'ID of the skill to update' },
      changes: { type: 'object', additionalProperties: true, description: 'Changes to apply to the skill' },
    },
    required: ['skillId', 'changes'],
    additionalProperties: false,
  },
  outputSchema: {
    type: 'object',
    properties: {
      skillId: { type: 'string' },
      newVersion: { type: 'string' },
    },
    required: ['skillId', 'newVersion'],
  },
  permissions: [],
  requiredBindings: [],
  networkRequirements: [],
};

export function createSkillUpdateLocalHandler(deps: SkillUpdateLocalDeps): ToolHandler {
  return {
    manifest: SKILL_UPDATE_LOCAL_MANIFEST,
    async execute(args: Record<string, unknown>, _context: ToolExecutionContext): Promise<unknown> {
      const skillId = args.skillId as string;
      const changes = (args.changes as Record<string, unknown>) ?? {};
      return await deps.update(skillId, changes);
    },
  };
}
