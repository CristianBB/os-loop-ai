import { describe, it, expect } from 'vitest';
import { createSystemResolveInstallRecipeHandler } from '@/lib/tools/handlers/runtime/system-resolve-install-recipe';
import type { ToolExecutionContext } from '@/lib/tools/tool-handler';
import type { UUIDv7 } from '@/types';
import type { BridgeToolRecipeResolveResponse } from '@/lib/bridge/contracts';
import { makeBridgeToolRecipeResolveSuccess, makeBridgeToolRecipeResolveFailure } from '../bridge-test-helpers';

const ctx: ToolExecutionContext = {
  runId: '01942e8f-0000-7000-8000-000000000001' as UUIDv7,
  executionId: '01942e8f-0000-7000-8000-000000000003' as UUIDv7,
};

const resolveArgs = {
  toolId: 'ripgrep',
  platform: 'macos',
  architecture: 'arm64',
  availablePackageManagers: ['brew', 'npm'],
  requestedVersion: null,
};

describe('system-resolve-install-recipe', () => {
  it('returns resolved recipe on success', async () => {
    const success = makeBridgeToolRecipeResolveSuccess();
    const handler = createSystemResolveInstallRecipeHandler({
      resolveToolRecipe: async () => success,
      isBridgeCapable: () => true,
    });

    const result = (await handler.execute(resolveArgs, ctx)) as BridgeToolRecipeResolveResponse;

    expect(result.resolved).toBe(true);
    if (result.resolved) {
      expect(result.recipe.toolId).toBe('ripgrep');
      expect(result.recipe.installMethod.command).toBe('brew install ripgrep');
    }
  });

  it('returns failure reason on resolution failure', async () => {
    const failure = makeBridgeToolRecipeResolveFailure({
      reason: { code: 'platform_not_supported', message: 'Windows not supported for this tool' },
    });
    const handler = createSystemResolveInstallRecipeHandler({
      resolveToolRecipe: async () => failure,
      isBridgeCapable: () => true,
    });

    const result = (await handler.execute(resolveArgs, ctx)) as BridgeToolRecipeResolveResponse;

    expect(result.resolved).toBe(false);
    if (!result.resolved) {
      expect(result.reason.code).toBe('platform_not_supported');
      expect(result.reason.message).toContain('Windows');
    }
  });

  it('returns error when bridge not capable', async () => {
    const handler = createSystemResolveInstallRecipeHandler({
      resolveToolRecipe: async () => { throw new Error('should not be called'); },
      isBridgeCapable: () => false,
    });

    const result = (await handler.execute(resolveArgs, ctx)) as Record<string, unknown>;

    expect(result.error).toBe('Bridge with tool_install_recipes capability required');
  });

  it('has correct manifest name', () => {
    const handler = createSystemResolveInstallRecipeHandler({
      resolveToolRecipe: async () => makeBridgeToolRecipeResolveSuccess(),
      isBridgeCapable: () => false,
    });
    expect(handler.manifest.name).toBe('system_resolve_install_recipe');
  });
});
