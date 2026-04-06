import type { ToolManifest, UUIDv7 } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';

export interface SkillExecuteDeps {
  execute: (skillId: string, args: Record<string, unknown>, workspaceId?: string) => Promise<{ result: unknown; error: string | null; duration: number; hasViews: boolean; slug: string; skillId: string; workspaceId: string | null }>;
}

export const SKILL_EXECUTE_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-000000000203' as UUIDv7,
  name: 'skill_execute',
  description: 'Execute an installed skill by its instance UUID with the given arguments. For skills that require a workspace, pass the workspaceId of an existing workspace.',
  version: '1.0.0',
  inputSchema: {
    type: 'object',
    properties: {
      skillId: { type: 'string', description: 'The UUID of the skill instance to execute (from skill_install or skill_list_installed output)' },
      args: { type: 'object', additionalProperties: true, description: 'Arguments to pass to the skill' },
      workspaceId: { type: 'string', description: 'Optional workspace ID to execute the skill within. Required for skills with workspaceSupport.' },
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
      skillId: { type: 'string' },
      workspaceId: { type: ['string', 'null'] },
    },
    required: ['result', 'error', 'duration', 'hasViews', 'slug', 'skillId', 'workspaceId'],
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
      const workspaceId = args.workspaceId as string | undefined;
      return await deps.execute(skillId, skillArgs, workspaceId);
    },
  };
}
