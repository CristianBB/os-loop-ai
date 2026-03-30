import type { ToolManifest, UUIDv7 } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';
import type { BridgeToolRecipeListResponse } from '@/lib/bridge/contracts';

export interface SystemListInstallRecipesDeps {
  listToolRecipes: () => Promise<BridgeToolRecipeListResponse>;
  isBridgeCapable: () => boolean;
}

export const SYSTEM_LIST_INSTALL_RECIPES_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-000000000510' as UUIDv7,
  name: 'system_list_install_recipes',
  description:
    'List available tool install recipes from the OS Loop Bridge. Recipes provide curated, platform-aware installation methods for known tools. Only available when bridge is active with tool_install_recipes capability.',
  version: '1.0.0',
  inputSchema: {
    type: 'object',
    properties: {},
    additionalProperties: false,
  },
  outputSchema: {
    type: 'object',
    properties: {
      recipes: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            toolId: { type: 'string' },
            displayName: { type: 'string' },
            supportedPlatforms: { type: 'array', items: { type: 'string' } },
            supportedArchitectures: { type: 'array', items: { type: 'string' } },
            installMethods: { type: 'array' },
            verify: { type: 'object' },
          },
        },
      },
      error: { type: 'string' },
    },
  },
  permissions: [],
  requiredBindings: [],
  networkRequirements: [],
};

export function createSystemListInstallRecipesHandler(deps: SystemListInstallRecipesDeps): ToolHandler {
  return {
    manifest: SYSTEM_LIST_INSTALL_RECIPES_MANIFEST,
    async execute(_args: Record<string, unknown>, _context: ToolExecutionContext): Promise<unknown> {
      if (!deps.isBridgeCapable()) {
        return { error: 'Bridge with tool_install_recipes capability required' };
      }
      const response = await deps.listToolRecipes();
      return { recipes: response.recipes };
    },
  };
}
