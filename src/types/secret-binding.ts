import type { IsoDateString, UUIDv7, Timestamped } from './common';

/** Secret kind classification for requirement declarations. */
export type SecretKind =
  | 'token'
  | 'password'
  | 'api_key'
  | 'oauth_client'
  | 'oauth_refresh_token'
  | 'certificate'
  | 'generic';

/** Secret binding runtime status. */
export type SecretBindingStatus = 'active' | 'missing' | 'invalid' | 'rotated';

/**
 * Version-level declaration of a required or optional secret.
 * Declared in SkillVersion.secretRequirements, consumed by SkillInstance bindings.
 */
export interface SecretRequirementDefinition {
  key: string;
  label: string;
  description: string | null;
  required: boolean;
  secretKind: SecretKind;
  allowReuseAcrossInstances: boolean;
  metadata: Record<string, unknown>;
}

/**
 * Instance-level binding between a declared secret requirement and a vault entry.
 * Unique constraint: (workspaceId, skillInstanceId, requirementKey).
 */
export interface SecretBinding extends Timestamped {
  readonly id: UUIDv7;
  workspaceId: string;
  skillInstanceId: UUIDv7;
  requirementKey: string;
  vaultSecretRef: string;
  status: SecretBindingStatus;
  lastValidatedAt: IsoDateString | null;
  metadata: Record<string, unknown>;
}
