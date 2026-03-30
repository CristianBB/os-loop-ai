import { describe, it, expect } from 'vitest';
import { validateManifest } from '@/lib/tools/validate-manifest';
import { makeToolManifest } from './tools-test-helpers';

describe('validateManifest', () => {
  it('accepts a valid manifest', () => {
    const manifest = makeToolManifest();
    const result = validateManifest(manifest);
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('rejects null input', () => {
    const result = validateManifest(null);
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
  });

  it('rejects undefined input', () => {
    const result = validateManifest(undefined);
    expect(result.valid).toBe(false);
  });

  it('rejects empty name', () => {
    const manifest = makeToolManifest({ name: '' });
    const result = validateManifest(manifest);
    expect(result.valid).toBe(false);
    expect(result.errors).toContainEqual(
      expect.objectContaining({ field: 'name' }),
    );
  });

  it('rejects name with invalid characters', () => {
    const manifest = makeToolManifest({ name: 'My Tool!' });
    const result = validateManifest(manifest);
    expect(result.valid).toBe(false);
    expect(result.errors).toContainEqual(
      expect.objectContaining({ field: 'name' }),
    );
  });

  it('rejects name starting with a number', () => {
    const manifest = makeToolManifest({ name: '1tool' });
    const result = validateManifest(manifest);
    expect(result.valid).toBe(false);
    expect(result.errors).toContainEqual(
      expect.objectContaining({ field: 'name' }),
    );
  });

  it('accepts name with underscores and numbers', () => {
    const manifest = makeToolManifest({ name: 'my_tool_2' });
    const result = validateManifest(manifest);
    expect(result.valid).toBe(true);
  });

  it('rejects empty description', () => {
    const manifest = makeToolManifest({ description: '' });
    const result = validateManifest(manifest);
    expect(result.valid).toBe(false);
    expect(result.errors).toContainEqual(
      expect.objectContaining({ field: 'description' }),
    );
  });

  it('rejects invalid version format', () => {
    const manifest = makeToolManifest({ version: 'v1' });
    const result = validateManifest(manifest);
    expect(result.valid).toBe(false);
    expect(result.errors).toContainEqual(
      expect.objectContaining({ field: 'version' }),
    );
  });

  it('accepts valid semver version', () => {
    const manifest = makeToolManifest({ version: '2.10.3' });
    const result = validateManifest(manifest);
    expect(result.valid).toBe(true);
  });

  it('rejects inputSchema without type object', () => {
    const manifest = makeToolManifest({ inputSchema: { type: 'string' } });
    const result = validateManifest(manifest);
    expect(result.valid).toBe(false);
    expect(result.errors).toContainEqual(
      expect.objectContaining({ field: 'inputSchema' }),
    );
  });

  it('rejects outputSchema without type object', () => {
    const manifest = makeToolManifest({ outputSchema: {} });
    const result = validateManifest(manifest);
    expect(result.valid).toBe(false);
    expect(result.errors).toContainEqual(
      expect.objectContaining({ field: 'outputSchema' }),
    );
  });

  it('rejects permission with invalid type', () => {
    const manifest = makeToolManifest({
      permissions: [{ type: 'unknown' as never, scope: 'x', description: 'y' }],
    });
    const result = validateManifest(manifest);
    expect(result.valid).toBe(false);
    expect(result.errors).toContainEqual(
      expect.objectContaining({ field: 'permissions[0].type' }),
    );
  });

  it('accepts valid permissions', () => {
    const manifest = makeToolManifest({
      permissions: [
        { type: 'network', scope: 'fetch', description: 'Fetch data' },
        { type: 'storage', scope: 'read', description: 'Read storage' },
      ],
    });
    const result = validateManifest(manifest);
    expect(result.valid).toBe(true);
  });

  it('rejects networkRequirement without urlPattern', () => {
    const manifest = makeToolManifest({
      networkRequirements: [{ urlPattern: '', methods: ['GET'], description: 'x' }],
    });
    const result = validateManifest(manifest);
    expect(result.valid).toBe(false);
    expect(result.errors).toContainEqual(
      expect.objectContaining({ field: 'networkRequirements[0].urlPattern' }),
    );
  });

  it('rejects networkRequirement with empty methods', () => {
    const manifest = makeToolManifest({
      networkRequirements: [{ urlPattern: 'https://api.example.com/*', methods: [], description: 'x' }],
    });
    const result = validateManifest(manifest);
    expect(result.valid).toBe(false);
    expect(result.errors).toContainEqual(
      expect.objectContaining({ field: 'networkRequirements[0].methods' }),
    );
  });

  it('collects multiple errors at once', () => {
    const manifest = makeToolManifest({ name: '', version: 'bad', description: '' });
    const result = validateManifest(manifest);
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThanOrEqual(3);
  });
});
