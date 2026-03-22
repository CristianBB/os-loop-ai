import type { ToolManifest, PermissionType } from '@/types';

export interface ManifestValidationError {
  field: string;
  message: string;
}

export interface ManifestValidationResult {
  valid: boolean;
  errors: ManifestValidationError[];
}

const VALID_NAME_PATTERN = /^[a-z][a-z0-9_]*$/;
const VALID_VERSION_PATTERN = /^\d+\.\d+\.\d+$/;
const VALID_PERMISSION_TYPES: ReadonlySet<PermissionType> = new Set([
  'network',
  'storage',
  'vault',
  'conversation',
]);

export function validateManifest(manifest: unknown): ManifestValidationResult {
  const errors: ManifestValidationError[] = [];

  if (manifest === null || manifest === undefined || typeof manifest !== 'object') {
    return { valid: false, errors: [{ field: 'manifest', message: 'Manifest must be a non-null object' }] };
  }

  const m = manifest as ToolManifest;

  if (typeof m.id !== 'string' || m.id.length === 0) {
    errors.push({ field: 'id', message: 'id must be a non-empty string' });
  }

  if (typeof m.name !== 'string' || !VALID_NAME_PATTERN.test(m.name)) {
    errors.push({
      field: 'name',
      message: 'name must match /^[a-z][a-z0-9_]*$/ (lowercase, starts with letter, underscores allowed)',
    });
  }

  if (typeof m.description !== 'string' || m.description.length === 0) {
    errors.push({ field: 'description', message: 'description must be a non-empty string' });
  }

  if (typeof m.version !== 'string' || !VALID_VERSION_PATTERN.test(m.version)) {
    errors.push({ field: 'version', message: 'version must be a semver string (e.g. 1.0.0)' });
  }

  if (
    m.inputSchema === null ||
    m.inputSchema === undefined ||
    typeof m.inputSchema !== 'object' ||
    (m.inputSchema as Record<string, unknown>).type !== 'object'
  ) {
    errors.push({ field: 'inputSchema', message: 'inputSchema must be a JSON Schema with type "object"' });
  }

  if (
    m.outputSchema === null ||
    m.outputSchema === undefined ||
    typeof m.outputSchema !== 'object' ||
    (m.outputSchema as Record<string, unknown>).type !== 'object'
  ) {
    errors.push({ field: 'outputSchema', message: 'outputSchema must be a JSON Schema with type "object"' });
  }

  if (Array.isArray(m.permissions)) {
    for (let i = 0; i < m.permissions.length; i++) {
      const perm = m.permissions[i];
      if (!VALID_PERMISSION_TYPES.has(perm.type)) {
        errors.push({
          field: `permissions[${i}].type`,
          message: `Invalid permission type "${perm.type}". Must be one of: ${[...VALID_PERMISSION_TYPES].join(', ')}`,
        });
      }
    }
  }

  if (Array.isArray(m.networkRequirements)) {
    for (let i = 0; i < m.networkRequirements.length; i++) {
      const nr = m.networkRequirements[i];
      if (typeof nr.urlPattern !== 'string' || nr.urlPattern.length === 0) {
        errors.push({
          field: `networkRequirements[${i}].urlPattern`,
          message: 'urlPattern must be a non-empty string',
        });
      }
      if (!Array.isArray(nr.methods) || nr.methods.length === 0) {
        errors.push({
          field: `networkRequirements[${i}].methods`,
          message: 'methods must be a non-empty array',
        });
      }
    }
  }

  return { valid: errors.length === 0, errors };
}
