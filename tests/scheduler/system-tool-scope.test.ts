import { describe, it, expect } from 'vitest';
import type { SystemToolScope } from '@/types';

describe('SystemToolScope with allowedInstallSources', () => {
  it('accepts scope without allowedInstallSources (backward compat)', () => {
    const scope: SystemToolScope = {
      usesSystemTools: true,
      allowedSystemOperations: {
        installTools: true,
        executeCommands: false,
      },
    };

    expect(scope.usesSystemTools).toBe(true);
    expect(scope.allowedInstallSources).toBeUndefined();
  });

  it('accepts scope with recipe-only install sources', () => {
    const scope: SystemToolScope = {
      usesSystemTools: true,
      allowedSystemOperations: {
        installTools: true,
        executeCommands: false,
      },
      allowedInstallSources: {
        recipe: true,
        custom: false,
      },
    };

    expect(scope.allowedInstallSources).toEqual({ recipe: true, custom: false });
  });

  it('accepts scope with both recipe and custom install sources', () => {
    const scope: SystemToolScope = {
      usesSystemTools: true,
      allowedSystemOperations: {
        installTools: true,
        executeCommands: true,
      },
      allowedInstallSources: {
        recipe: true,
        custom: true,
      },
    };

    expect(scope.allowedInstallSources).toEqual({ recipe: true, custom: true });
  });
});
