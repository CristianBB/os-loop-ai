import type { SkillHostVault } from '@/types';
import type { SkillRequiredBinding } from '@/types/skill-manifest';

export interface HostVaultDeps {
  declaredBindings: SkillRequiredBinding[];
  resolveBindingFn: (bindingName: string) => Promise<string>;
}

export function createHostVault(deps: HostVaultDeps): SkillHostVault {
  return {
    async resolveBinding(bindingName: string): Promise<string> {
      const declared = deps.declaredBindings.find((b) => b.name === bindingName);
      if (!declared) {
        throw new Error(
          `Binding "${bindingName}" is not declared in the skill manifest. ` +
          `Declared bindings: ${deps.declaredBindings.map((b) => b.name).join(', ') || '(none)'}`,
        );
      }

      return deps.resolveBindingFn(bindingName);
    },
  };
}
