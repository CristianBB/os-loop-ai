import type { IsoDateString, UUIDv7, Timestamped } from './common';

/**
 * Encrypted secret stored in IndexedDB.
 * `encryptedValue` (ArrayBuffer) and `iv` (Uint8Array) require special serialization.
 */
export interface SecretRecord extends Timestamped {
  readonly id: UUIDv7;
  name: string;
  encryptedValue: ArrayBuffer;
  iv: Uint8Array;
}

export interface CredentialBinding {
  readonly id: UUIDv7;
  readonly secretId: UUIDv7;
  targetType: 'tool' | 'skill';
  targetId: string;
  scope: string;
  allowedDomains: string[];
  allowedTools: string[];
  createdAt: IsoDateString;
  revokedAt: IsoDateString | null;
}

export interface BindingValidationResult {
  readonly bindingId: UUIDv7;
  valid: boolean;
  errors: string[];
}
