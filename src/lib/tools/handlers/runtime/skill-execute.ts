import type { ToolManifest, UUIDv7 } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';

export interface SkillExecuteDeps {
  execute: (skillId: string, args: Record<string, unknown>) => Promise<{ result: unknown; error: string | null; duration: number; hasViews: boolean; slug: string; workspaceId: string | null }>;
}

export const SKILL_EXECUTE_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-000000000203' as UUIDv7,
  name: 'skill_execute',
  description: 'Execute an installed skill by its ID or name with the given arguments.',
  version: '1.0.0',
  inputSchema: {
    type: 'object',
    properties: {
      skillId: { type: 'string', description: 'The ID or name of the skill to execute' },
      args: { type: 'object', additionalProperties: true, description: 'Arguments to pass to the skill' },
    },
    required: ['skillId', 'args'],
    additionalProperties: false,
  },
  outputSchema: {
    type: 'object',
    properties: {
      result: {},
      error: { type: ['string', 'null'] },
      duration: { type: 'number' },
      hasViews: { type: 'boolean' },
      slug: { type: 'string' },
      workspaceId: { type: ['string', 'null'] },
    },
    required: ['result', 'error', 'duration', 'hasViews', 'slug', 'workspaceId'],
  },
  permissions: [],
  requiredBindings: [],
  networkRequirements: [],
};

export function createSkillExecuteHandler(deps: SkillExecuteDeps): ToolHandler {
  return {
    manifest: SKILL_EXECUTE_MANIFEST,
    async execute(args: Record<string, unknown>, _context: ToolExecutionContext): Promise<unknown> {
      const skillId = args.skillId as string;
      const skillArgs = (args.args as Record<string, unknown>) ?? {};
      return await deps.execute(skillId, skillArgs);
    },
  };
}
