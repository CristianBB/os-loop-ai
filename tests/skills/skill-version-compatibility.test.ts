import { describe, it, expect } from 'vitest';
import { checkVersionCompatibility, computeCompatibilityHash } from '@/lib/skills/skill-version-compatibility';
import type { SecretRequirementDefinition } from '@/types/secret-binding';

function makeReq(overrides: Partial<SecretRequirementDefinition> & { key: string }): SecretRequirementDefinition {
  return {
    label: overrides.key,
    description: null,
    required: true,
    secretKind: 'generic',
    allowReuseAcrossInstances: false,
    metadata: {},
    ...overrides,
  };
}

describe('checkVersionCompatibility', () => {
  it('preserves all bindings when requirements are identical', () => {
    const reqs = [makeReq({ key: 'api-token', secretKind: 'api_key' })];
    const result = checkVersionCompatibility(reqs, reqs, null, null, ['api-token']);

    expect(result.preservedBindings).toEqual(['api-token']);
    expect(result.missingRequirements).toHaveLength(0);
    expect(result.invalidatedBindings).toHaveLength(0);
    expect(result.requiredUserAction).toBe(false);
    expect(result.resultingInstanceStatus).toBe('ready');
  });

  it('flags missing requirements for new required keys', () => {
    const oldReqs = [makeReq({ key: 'token-a' })];
    const newReqs = [
      makeReq({ key: 'token-a' }),
      makeReq({ key: 'token-b', required: true }),
    ];
    const result = checkVersionCompatibility(oldReqs, newReqs, null, null, ['token-a']);

    expect(result.preservedBindings).toContain('token-a');
    expect(result.missingRequirements).toContain('token-b');
    expect(result.requiredUserAction).toBe(true);
    expect(result.resultingInstanceStatus).toBe('needs_reconfiguration');
  });

  it('invalidates bindings when secretKind changes', () => {
    const oldReqs = [makeReq({ key: 'cred', secretKind: 'api_key' })];
    const newReqs = [makeReq({ key: 'cred', secretKind: 'oauth_client' })];
    const result = checkVersionCompatibility(oldReqs, newReqs, null, null, ['cred']);

    expect(result.invalidatedBindings).toContain('cred');
    expect(result.requiredUserAction).toBe(true);
  });

  it('does not flag missing when new optional key is unbound', () => {
    const oldReqs: SecretRequirementDefinition[] = [];
    const newReqs = [makeReq({ key: 'optional-key', required: false })];
    const result = checkVersionCompatibility(oldReqs, newReqs, null, null, []);

    expect(result.missingRequirements).toHaveLength(0);
    expect(result.requiredUserAction).toBe(false);
  });

  it('detects incompatible config schema changes', () => {
    const oldSchema = { type: 'object', required: ['url'], properties: { url: { type: 'string' } } };
    const newSchema = { type: 'object', required: ['url', 'apiKey'], properties: { url: { type: 'string' }, apiKey: { type: 'string' } } };

    const result = checkVersionCompatibility([], [], oldSchema, newSchema, []);

    expect(result.missingRequirements).toContain('__config_schema_changed__');
    expect(result.requiredUserAction).toBe(true);
  });
});

describe('computeCompatibilityHash', () => {
  it('returns "empty" for no requirements', () => {
    expect(computeCompatibilityHash([])).toBe('empty');
  });

  it('produces deterministic hash for same requirements in any order', () => {
    const reqs = [
      makeReq({ key: 'b', secretKind: 'token' }),
      makeReq({ key: 'a', secretKind: 'api_key' }),
    ];
    const revsReqs = [...reqs].reverse();
    expect(computeCompatibilityHash(reqs)).toBe(computeCompatibilityHash(revsReqs));
  });

  it('produces different hash for different requirements', () => {
    const hash1 = computeCompatibilityHash([makeReq({ key: 'a', secretKind: 'api_key' })]);
    const hash2 = computeCompatibilityHash([makeReq({ key: 'b', secretKind: 'api_key' })]);
    expect(hash1).not.toBe(hash2);
  });
});
