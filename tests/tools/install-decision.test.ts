import { describe, it, expect } from 'vitest';
import { resolveInstallDecision } from '@/lib/tools/install-decision';
import type { BridgeToolRecipeResolveResponse } from '@/lib/bridge/contracts';

describe('resolveInstallDecision', () => {
  const baseRequest = {
    toolId: 'ripgrep',
    platform: 'macos' as const,
    architecture: 'arm64',
    availablePackageManagers: ['brew' as const],
    requestedVersion: null,
  };

  it('returns unavailable when bridge is not active', async () => {
    const result = await resolveInstallDecision(
      {
        isBridgeActive: () => false,
        hasRecipeCapability: () => true,
        resolveRecipe: async () => { throw new Error('should not be called'); },
      },
      baseRequest,
    );

    expect(result).toEqual({
      outcome: 'unavailable',
      reason: 'Bridge must be active for tool installation',
    });
  });

  it('returns custom when bridge has no recipe capability', async () => {
    const result = await resolveInstallDecision(
      {
        isBridgeActive: () => true,
        hasRecipeCapability: () => false,
        resolveRecipe: async () => { throw new Error('should not be called'); },
      },
      baseRequest,
    );

    expect(result).toEqual({
      outcome: 'custom',
      reason: 'Bridge does not have tool_install_recipes capability',
    });
  });

  it('returns recipe when resolution succeeds', async () => {
    const resolvedRecipe = {
      toolId: 'ripgrep',
      displayName: 'ripgrep',
      installMethod: { kind: 'package_manager' as const, packageManager: 'brew' as const, command: 'brew install ripgrep' },
      requestedVersion: null,
      verify: { command: 'rg', args: ['--version'] },
    };

    const successResponse: BridgeToolRecipeResolveResponse = {
      resolved: true,
      recipe: resolvedRecipe,
    };

    const result = await resolveInstallDecision(
      {
        isBridgeActive: () => true,
        hasRecipeCapability: () => true,
        resolveRecipe: async () => successResponse,
      },
      baseRequest,
    );

    expect(result).toEqual({
      outcome: 'recipe',
      resolvedRecipe,
    });
  });

  it('returns custom when recipe resolution fails with tool_not_found', async () => {
    const failureResponse: BridgeToolRecipeResolveResponse = {
      resolved: false,
      reason: { code: 'tool_not_found', message: 'No recipe for tool "unknown-tool"' },
    };

    const result = await resolveInstallDecision(
      {
        isBridgeActive: () => true,
        hasRecipeCapability: () => true,
        resolveRecipe: async () => failureResponse,
      },
      baseRequest,
    );

    expect(result).toEqual({
      outcome: 'custom',
      reason: 'No recipe for tool "unknown-tool"',
    });
  });

  it('returns error when recipe resolution fails with platform_not_supported', async () => {
    const failureResponse: BridgeToolRecipeResolveResponse = {
      resolved: false,
      reason: { code: 'platform_not_supported', message: 'Tool does not support macos' },
    };

    const result = await resolveInstallDecision(
      {
        isBridgeActive: () => true,
        hasRecipeCapability: () => true,
        resolveRecipe: async () => failureResponse,
      },
      baseRequest,
    );

    expect(result).toEqual({
      outcome: 'error',
      failureCode: 'platform_not_supported',
      message: 'Tool does not support macos',
    });
  });

  it('returns error when recipe resolution fails with no_compatible_install_method', async () => {
    const failureResponse: BridgeToolRecipeResolveResponse = {
      resolved: false,
      reason: { code: 'no_compatible_install_method', message: 'No compatible install method available' },
    };

    const result = await resolveInstallDecision(
      {
        isBridgeActive: () => true,
        hasRecipeCapability: () => true,
        resolveRecipe: async () => failureResponse,
      },
      baseRequest,
    );

    expect(result).toEqual({
      outcome: 'error',
      failureCode: 'no_compatible_install_method',
      message: 'No compatible install method available',
    });
  });
});
