import { describe, it, expect } from 'vitest';
import {
  validateBinding,
  matchesDomainPattern,
} from '@/lib/vault/binding-validation-service';
import type { CredentialBinding, IsoDateString } from '@/types';
import type { BindingValidationContext } from '@/lib/vault/binding-validation-service';
import { makeId, ts } from '../db/db-test-helpers';

const now = '2025-06-01T00:00:00.000Z' as IsoDateString;

function makeBinding(overrides: Partial<CredentialBinding> = {}): CredentialBinding {
  return {
    id: makeId(1),
    secretId: makeId(10),
    targetType: 'tool',
    targetId: 'web-search',
    scope: 'api_key',
    allowedDomains: ['https://api.search.com/*'],
    allowedTools: [],
    createdAt: ts,
    revokedAt: null,
    ...overrides,
  };
}

function makeContext(overrides: Partial<BindingValidationContext> = {}): BindingValidationContext {
  return {
    targetType: 'tool',
    targetId: 'web-search',
    ...overrides,
  };
}

describe('binding-validation-service', () => {
  describe('validateBinding', () => {
    it('valid binding passes all checks', () => {
      const result = validateBinding(makeBinding(), makeContext(), now);
      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
      expect(result.bindingId).toBe(makeId(1));
    });

    it('revoked binding is invalid', () => {
      const binding = makeBinding({ revokedAt: ts });
      const result = validateBinding(binding, makeContext(), now);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('Binding has been revoked');
    });

    it('wrong targetType is invalid', () => {
      const result = validateBinding(
        makeBinding(),
        makeContext({ targetType: 'skill' }),
        now,
      );
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('Binding target does not match');
    });

    it('wrong targetId is invalid', () => {
      const result = validateBinding(
        makeBinding(),
        makeContext({ targetId: 'other-tool' }),
        now,
      );
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('Binding target does not match');
    });

    it('tool not in allowedTools is invalid', () => {
      const binding = makeBinding({ allowedTools: ['tool-a', 'tool-b'] });
      const result = validateBinding(
        binding,
        makeContext({ toolId: 'tool-c' }),
        now,
      );
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('Tool not in allowlist');
    });

    it('tool in allowedTools is valid', () => {
      const binding = makeBinding({ allowedTools: ['tool-a', 'tool-b'] });
      const result = validateBinding(
        binding,
        makeContext({ toolId: 'tool-a' }),
        now,
      );
      expect(result.valid).toBe(true);
    });

    it('empty allowedTools allows any tool', () => {
      const binding = makeBinding({ allowedTools: [] });
      const result = validateBinding(
        binding,
        makeContext({ toolId: 'any-tool' }),
        now,
      );
      expect(result.valid).toBe(true);
    });

    it('domain not matching any pattern is invalid', () => {
      const binding = makeBinding({ allowedDomains: ['https://api.search.com/*'] });
      const result = validateBinding(
        binding,
        makeContext({ requestDomain: 'https://evil.com/steal' }),
        now,
      );
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('Domain not in allowlist');
    });

    it('domain matching a pattern is valid', () => {
      const binding = makeBinding({ allowedDomains: ['https://api.search.com/*'] });
      const result = validateBinding(
        binding,
        makeContext({ requestDomain: 'https://api.search.com/v1/query' }),
        now,
      );
      expect(result.valid).toBe(true);
    });

    it('no requestDomain skips domain check', () => {
      const binding = makeBinding({ allowedDomains: ['https://api.search.com/*'] });
      const result = validateBinding(binding, makeContext(), now);
      expect(result.valid).toBe(true);
    });

    it('collects multiple errors', () => {
      const binding = makeBinding({
        revokedAt: ts,
        allowedTools: ['tool-a'],
      });
      const result = validateBinding(
        binding,
        makeContext({ targetType: 'skill', toolId: 'tool-b', requestDomain: 'https://evil.com' }),
        now,
      );
      expect(result.valid).toBe(false);
      expect(result.errors.length).toBeGreaterThanOrEqual(2);
    });
  });

  describe('matchesDomainPattern', () => {
    it('exact match works', () => {
      expect(matchesDomainPattern('https://api.openai.com/v1', 'https://api.openai.com/v1')).toBe(true);
    });

    it('wildcard path matches any subpath', () => {
      expect(matchesDomainPattern('https://api.openai.com/v1/chat', 'https://api.openai.com/*')).toBe(true);
    });

    it('wildcard matches root path', () => {
      expect(matchesDomainPattern('https://api.openai.com/', 'https://api.openai.com/*')).toBe(true);
    });

    it('different protocol does not match', () => {
      expect(matchesDomainPattern('http://api.openai.com/v1', 'https://api.openai.com/*')).toBe(false);
    });

    it('different host does not match', () => {
      expect(matchesDomainPattern('https://evil.com/v1', 'https://api.openai.com/*')).toBe(false);
    });

    it('subdomain does not match parent pattern', () => {
      expect(matchesDomainPattern('https://sub.api.openai.com/v1', 'https://api.openai.com/*')).toBe(false);
    });
  });
});
