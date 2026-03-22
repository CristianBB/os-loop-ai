import type { SecretSyncPolicy, SyncEntityType, SyncRemoteRecord } from '@/types';

const VALID_SYNC_ENTITY_TYPES: Set<string> = new Set<SyncEntityType>([
  'conversations',
  'messages',
  'memories',
  'agentDocuments',
  'skillMetadata',
  'settings',
]);

const VAULT_ENTITY_TYPES: Set<string> = new Set([
  'secretRecords',
  'credentialBindings',
]);

const SECRET_DATA_FIELDS = ['encryptedValue', 'iv'];

export function shouldSyncSecret(policy: SecretSyncPolicy): boolean {
  switch (policy) {
    case 'never':
      return false;
    case 'encrypted_only':
      return true;
    default:
      return false;
  }
}

export function validateSyncPayload(records: SyncRemoteRecord[]): SyncRemoteRecord[] {
  return records.filter((record) => {
    // Strip any record whose entityType is a vault type
    if (VAULT_ENTITY_TYPES.has(record.entityType)) {
      return false;
    }
    // Only allow known sync entity types
    return VALID_SYNC_ENTITY_TYPES.has(record.entityType);
  });
}

export function assertNoPlaintextSecrets(records: SyncRemoteRecord[]): void {
  for (const record of records) {
    const data = record.data;
    if (!data || typeof data !== 'object') continue;

    // Check if data contains vault-like fields that would indicate a plaintext secret leak
    const hasEncryptedValue =
      'encryptedValue' in data && typeof data.encryptedValue === 'string';
    const hasIv = 'iv' in data && typeof data.iv === 'string';

    if (hasEncryptedValue) {
      throw new Error(
        `Plaintext secret detected in sync payload for entity ${record.entityId}: ` +
          `encryptedValue must never appear as a string in sync data`,
      );
    }

    if (hasEncryptedValue && hasIv) {
      throw new Error(
        `Plaintext secret detected in sync payload for entity ${record.entityId}: ` +
          `vault fields (encryptedValue, iv) must never appear in sync data`,
      );
    }
  }
}
