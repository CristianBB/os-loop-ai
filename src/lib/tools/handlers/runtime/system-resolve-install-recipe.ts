import type { ToolManifest, UUIDv7 } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';
import type { BridgeToolRecipeResolveRequest, BridgeToolRecipeResolveResponse } from '@/lib/bridge/contracts';

export interface SystemResolveInstallRecipeDeps {
  resolveToolRecipe: (req: BridgeToolRecipeResolveRequest) => Promise<BridgeToolRecipeResolveResponse>;
  isBridgeCapable: () => boolean;
}

export const SYSTEM_RESOLVE_INSTALL_RECIPE_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-000000000511' as UUIDv7,
  name: 'system_resolve_install_recipe',
  description:
    'Resolve the best install recipe for a tool given the current platform, architecture, and available package managers. Returns a concrete install command or a failure reason. Only available when bridge is active with tool_install_recipes capability.',
  version: '1.0.0',
  inputSchema: {
    type: 'object',
    properties: {
      toolId: { type: 'string', description: 'Unique identifier for the tool' },
      platform: { type: 'string', enum: ['macos', 'windows', 'linux'], description: 'Target platform' },
      architecture: { type: 'string', description: 'Target architecture (e.g. arm64, x86_64)' },
      availablePackageManagers: {
        type: 'array',
        items: { type: 'string', enum: ['brew', 'winget', 'choco', 'apt', 'dnf', 'pacman', 'npm', 'pipx', 'cargo'] },
        description: 'Package managers available on the host',
      },
      requestedVersion: { type: 'string', nullable: true, description: 'Specific version to install, or null for latest' },
    },
    required: ['toolId', 'platform', 'architecture', 'availablePackageManagers'],
    additionalProperties: false,
  },
  outputSchema: {
    type: 'object',
    properties: {
      resolved: { type: 'boolean' },
      recipe: { type: 'object' },
      reason: { type: 'object' },
      error: { type: 'string' },
    },
  },
  permissions: [],
  requiredBindings: [],
  networkRequirements: [],
};

export function createSystemResolveInstallRecipeHandler(deps: SystemResolveInstallRecipeDeps): ToolHandler {
  return {
    manifest: SYSTEM_RESOLVE_INSTALL_RECIPE_MANIFEST,
    async execute(args: Record<string, unknown>, _context: ToolExecutionContext): Promise<unknown> {
      if (!deps.isBridgeCapable()) {
        return { error: 'Bridge with tool_install_recipes capability required' };
      }
      const req = args as unknown as BridgeToolRecipeResolveRequest;
      const response = await deps.resolveToolRecipe(req);
      return response;
    },
  };
}
