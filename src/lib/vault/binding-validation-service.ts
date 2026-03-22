import type { CredentialBinding, BindingValidationResult, IsoDateString } from '@/types';

export interface BindingValidationContext {
  targetType: 'tool' | 'skill';
  targetId: string;
  toolId?: string;
  requestDomain?: string;
}

export function validateBinding(
  binding: CredentialBinding,
  context: BindingValidationContext,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  _now: IsoDateString,
): BindingValidationResult {
  const errors: string[] = [];

  if (binding.revokedAt !== null) {
    errors.push('Binding has been revoked');
  }

  if (binding.targetType !== context.targetType || binding.targetId !== context.targetId) {
    errors.push('Binding target does not match');
  }

  if (
    binding.allowedTools.length > 0 &&
    context.toolId !== undefined &&
    !binding.allowedTools.includes(context.toolId)
  ) {
    errors.push('Tool not in allowlist');
  }

  if (context.requestDomain !== undefined) {
    const domainAllowed =
      binding.allowedDomains.length === 0 ||
      binding.allowedDomains.some((pattern) =>
        matchesDomainPattern(context.requestDomain!, pattern),
      );
    if (!domainAllowed) {
      errors.push('Domain not in allowlist');
    }
  }

  return {
    bindingId: binding.id,
    valid: errors.length === 0,
    errors,
  };
}

export function matchesDomainPattern(domain: string, pattern: string): boolean {
  if (domain === pattern) return true;

  if (pattern.endsWith('*')) {
    const prefix = pattern.slice(0, -1);
    return domain.startsWith(prefix);
  }

  return false;
}
