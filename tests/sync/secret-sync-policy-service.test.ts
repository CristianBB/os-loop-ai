import { describe, it, expect } from 'vitest';
import {
  shouldSyncSecret,
  validateSyncPayload,
  assertNoPlaintextSecrets,
} from '@/lib/sync/secret-sync-policy-service';
import { makeSyncRemoteRecord } from './sync-test-helpers';
import type { IsoDateString, SyncRemoteRecord } from '@/types';

describe('secret-sync-policy-service', () => {
  describe('shouldSyncSecret', () => {
    it('returns false when policy is never', () => {
      expect(shouldSyncSecret('never')).toBe(false);
    });

    it('returns true when policy is encrypted_only', () => {
      expect(shouldSyncSecret('encrypted_only')).toBe(true);
    });
  });

  describe('validateSyncPayload', () => {
    it('strips records with vault entity types', () => {
      const records: SyncRemoteRecord[] = [
        makeSyncRemoteRecord({ entityType: 'conversations' }),
        // Simulating someone injecting vault-type records
        { ...makeSyncRemoteRecord(), entityType: 'secretRecords' as any },
        { ...makeSyncRemoteRecord(), entityType: 'credentialBindings' as any },
        makeSyncRemoteRecord({ entityType: 'messages' }),
      ];

      const filtered = validateSyncPayload(records);
      expect(filtered).toHaveLength(2);
      expect(filtered[0].entityType).toBe('conversations');
      expect(filtered[1].entityType).toBe('messages');
    });

    it('passes through all valid non-vault records unchanged', () => {
      const records: SyncRemoteRecord[] = [
        makeSyncRemoteRecord({ entityType: 'conversations' }),
        makeSyncRemoteRecord({ entityType: 'memories' }),
        makeSyncRemoteRecord({ entityType: 'agentDocuments' }),
        makeSyncRemoteRecord({ entityType: 'skillMetadata' }),
        makeSyncRemoteRecord({ entityType: 'settings' }),
      ];

      const filtered = validateSyncPayload(records);
      expect(filtered).toHaveLength(5);
    });

    it('returns empty array when all records are vault types', () => {
      const records: SyncRemoteRecord[] = [
        { ...makeSyncRemoteRecord(), entityType: 'secretRecords' as any },
        { ...makeSyncRemoteRecord(), entityType: 'credentialBindings' as any },
      ];

      const filtered = validateSyncPayload(records);
      expect(filtered).toHaveLength(0);
    });
  });

  describe('assertNoPlaintextSecrets', () => {
    it('does not throw for normal records', () => {
      const records: SyncRemoteRecord[] = [
        makeSyncRemoteRecord({
          entityType: 'conversations',
          data: { title: 'Hello', status: 'active' },
        }),
      ];

      expect(() => assertNoPlaintextSecrets(records)).not.toThrow();
    });

    it('throws when a record data contains encryptedValue as plaintext string', () => {
      const records: SyncRemoteRecord[] = [
        makeSyncRemoteRecord({
          entityType: 'settings',
          data: { encryptedValue: 'sk-abc123-plaintext-key' },
        }),
      ];

      expect(() => assertNoPlaintextSecrets(records)).toThrow(/plaintext secret/i);
    });

    it('throws when a record data contains a plaintext iv field alongside encryptedValue', () => {
      const records: SyncRemoteRecord[] = [
        makeSyncRemoteRecord({
          entityType: 'agentDocuments',
          data: { encryptedValue: 'data', iv: 'plain-iv' },
        }),
      ];

      expect(() => assertNoPlaintextSecrets(records)).toThrow(/plaintext secret/i);
    });
  });
});
