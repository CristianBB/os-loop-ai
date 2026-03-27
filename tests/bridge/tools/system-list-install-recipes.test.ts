import { describe, it, expect } from 'vitest';
import { createSystemListInstallRecipesHandler } from '@/lib/tools/handlers/runtime/system-list-install-recipes';
import type { ToolExecutionContext } from '@/lib/tools/tool-handler';
import type { UUIDv7 } from '@/types';
import { makeBridgeToolRecipe } from '../bridge-test-helpers';

const ctx: ToolExecutionContext = {
  runId: '01942e8f-0000-7000-8000-000000000001' as UUIDv7,
  executionId: '01942e8f-0000-7000-8000-000000000003' as UUIDv7,
};

describe('system-list-install-recipes', () => {
  it('returns recipes list from bridge when capable', async () => {
    const recipes = [makeBridgeToolRecipe(), makeBridgeToolRecipe({ toolId: 'fd', displayName: 'fd' })];
    const handler = createSystemListInstallRecipesHandler({
      listToolRecipes: async () => ({ recipes }),
      isBridgeCapable: () => true,
    });

    const result = (await handler.execute({}, ctx)) as Record<string, unknown>;

    expect((result.recipes as unknown[]).length).toBe(2);
  });

  it('returns error when bridge not capable', async () => {
    const handler = createSystemListInstallRecipesHandler({
      listToolRecipes: async () => { throw new Error('should not be called'); },
      isBridgeCapable: () => false,
    });

    const result = (await handler.execute({}, ctx)) as Record<string, unknown>;

    expect(result.error).toBe('Bridge with tool_install_recipes capability required');
  });

  it('has correct manifest name', () => {
    const handler = createSystemListInstallRecipesHandler({
      listToolRecipes: async () => ({ recipes: [] }),
      isBridgeCapable: () => false,
    });
    expect(handler.manifest.name).toBe('system_list_install_recipes');
  });
});
