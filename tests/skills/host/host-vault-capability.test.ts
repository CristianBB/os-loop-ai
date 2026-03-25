import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createHostVault } from '@/lib/skills/host/host-vault-capability';
import type { HostVaultDeps } from '@/lib/skills/host/host-vault-capability';
import type { SkillRequiredBinding } from '@/types/skill-manifest';

function makeBinding(name: string): SkillRequiredBinding {
  return {
    name,
    scope: 'skill',
    description: `Binding for ${name}`,
    required: true,
  };
}

describe('createHostVault', () => {
  let resolveBindingFn: ReturnType<typeof vi.fn>;
  let deps: HostVaultDeps;

  beforeEach(() => {
    resolveBindingFn = vi.fn().mockImplementation(async (name: string) => `secret-value-for-${name}`);
    deps = {
      declaredBindings: [makeBinding('API_KEY'), makeBinding('DATABASE_URL')],
      resolveBindingFn,
    };
  });

  it('resolves declared binding', async () => {
    const vault = createHostVault(deps);
    const value = await vault.resolveBinding('API_KEY');
    expect(value).toBe('secret-value-for-API_KEY');
    expect(resolveBindingFn).toHaveBeenCalledWith('API_KEY');
  });

  it('rejects undeclared binding', async () => {
    const vault = createHostVault(deps);
    await expect(vault.resolveBinding('UNDECLARED_SECRET')).rejects.toThrow(
      'Binding "UNDECLARED_SECRET" is not declared in the skill manifest',
    );
    expect(resolveBindingFn).not.toHaveBeenCalled();
  });

  it('passes through to resolveBindingFn', async () => {
    const vault = createHostVault(deps);

    await vault.resolveBinding('API_KEY');
    await vault.resolveBinding('DATABASE_URL');

    expect(resolveBindingFn).toHaveBeenCalledTimes(2);
    expect(resolveBindingFn).toHaveBeenCalledWith('API_KEY');
    expect(resolveBindingFn).toHaveBeenCalledWith('DATABASE_URL');
  });

  it('lists declared bindings in error message', async () => {
    const vault = createHostVault(deps);
    await expect(vault.resolveBinding('MISSING')).rejects.toThrow(
      'Declared bindings: API_KEY, DATABASE_URL',
    );
  });

  it('shows (none) when no bindings are declared', async () => {
    const vault = createHostVault({ declaredBindings: [], resolveBindingFn });
    await expect(vault.resolveBinding('ANY')).rejects.toThrow('(none)');
  });

  it('propagates errors from resolveBindingFn', async () => {
    resolveBindingFn.mockRejectedValue(new Error('Vault unavailable'));
    const vault = createHostVault(deps);
    await expect(vault.resolveBinding('API_KEY')).rejects.toThrow('Vault unavailable');
  });
});
