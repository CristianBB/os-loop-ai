import type { ToolManifest, UUIDv7 } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';

export interface SkillListInstalledDeps {
  listInstalled: () => Promise<
    Array<{ id: string; name: string; slug: string; description: string; capabilities: string[]; inputSchema: Record<string, unknown>; hasViews: boolean; workspaceSupport: string; executionMode: string; bridgeRequirement: string }>
  >;
}

export const SKILL_LIST_INSTALLED_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-000000000210' as UUIDv7,
  name: 'skill_list_installed',
  description:
    'List all currently installed and active skills with their IDs, names, descriptions, capabilities, and inputSchema. Use this to discover what skills are available before searching the marketplace. Use the inputSchema to know exactly what arguments to pass to skill_execute.',
  version: '1.0.0',
  inputSchema: {
    type: 'object',
    properties: {},
    required: [],
    additionalProperties: false,
  },
  outputSchema: {
    type: 'object',
    properties: {
      skills: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            name: { type: 'string' },
            slug: { type: 'string' },
            description: { type: 'string' },
            capabilities: { type: 'array', items: { type: 'string' } },
            inputSchema: { type: 'object', additionalProperties: true },
            hasViews: { type: 'boolean' },
            workspaceSupport: { type: 'string' },
            executionMode: { type: 'string' },
            bridgeRequirement: { type: 'string' },
          },
          required: ['id', 'name', 'slug', 'description', 'capabilities', 'inputSchema', 'hasViews', 'workspaceSupport', 'executionMode', 'bridgeRequirement'],
        },
      },
    },
    required: ['skills'],
  },
  permissions: [],
  requiredBindings: [],
  networkRequirements: [],
};

export function createSkillListInstalledHandler(deps: SkillListInstalledDeps): ToolHandler {
  return {
    manifest: SKILL_LIST_INSTALLED_MANIFEST,
    async execute(_args: Record<string, unknown>, _context: ToolExecutionContext): Promise<unknown> {
      const skills = await deps.listInstalled();
      return { skills };
    },
  };
}
