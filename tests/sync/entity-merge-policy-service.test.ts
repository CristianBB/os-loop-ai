import { describe, it, expect } from 'vitest';
import {
  getDefaultPolicies,
  getPolicyForEntity,
  resolveConflict,
} from '@/lib/sync/entity-merge-policy-service';
import { makeSyncRemoteRecord, syncId } from './sync-test-helpers';
import type { IsoDateString, SyncEntityType } from '@/types';

const ALL_ENTITY_TYPES: SyncEntityType[] = [
  'conversations',
  'messages',
  'memories',
  'agentDocuments',
  'skillMetadata',
  'settings',
];

describe('entity-merge-policy-service', () => {
  describe('getDefaultPolicies', () => {
    it('returns one policy per syncable entity type', () => {
      const policies = getDefaultPolicies();
      const types = policies.map((p) => p.entityType);

      for (const t of ALL_ENTITY_TYPES) {
        expect(types).toContain(t);
      }
      expect(policies.length).toBe(ALL_ENTITY_TYPES.length);
    });

    it('all default policies use last_write_wins', () => {
      const policies = getDefaultPolicies();
      for (const p of policies) {
        expect(p.strategy).toBe('last_write_wins');
      }
    });
  });

  describe('getPolicyForEntity', () => {
    it('returns correct policy for known entity type', () => {
      const policy = getPolicyForEntity('conversations');
      expect(policy.entityType).toBe('conversations');
      expect(policy.strategy).toBe('last_write_wins');
    });

    it('throws for unknown entity type', () => {
      expect(() => getPolicyForEntity('unknownType' as SyncEntityType)).toThrow();
    });
  });

  describe('resolveConflict', () => {
    it('picks the remote record when it has a newer updatedAt', () => {
      const policy = getPolicyForEntity('conversations');
      const local = makeSyncRemoteRecord({
        entityId: '01942e8f-8e3a-7000-8000-000000000001' as any,
        updatedAt: '2025-03-01T12:00:00.000Z' as IsoDateString,
        deviceId: syncId(),
      });
      const remote = makeSyncRemoteRecord({
        entityId: '01942e8f-8e3a-7000-8000-000000000001' as any,
        updatedAt: '2025-03-01T13:00:00.000Z' as IsoDateString,
        deviceId: syncId(),
      });

      const result = resolveConflict(policy, local, remote);
      expect(result.updatedAt).toBe('2025-03-01T13:00:00.000Z');
    });

    it('picks the local record when it has a newer updatedAt', () => {
      const policy = getPolicyForEntity('messages');
      const local = makeSyncRemoteRecord({
        updatedAt: '2025-03-01T14:00:00.000Z' as IsoDateString,
      });
      const remote = makeSyncRemoteRecord({
        updatedAt: '2025-03-01T12:00:00.000Z' as IsoDateString,
      });

      const result = resolveConflict(policy, local, remote);
      expect(result.updatedAt).toBe('2025-03-01T14:00:00.000Z');
    });

    it('tombstone (deletedAt set) always wins over non-deleted', () => {
      const policy = getPolicyForEntity('conversations');
      const local = makeSyncRemoteRecord({
        updatedAt: '2025-03-01T14:00:00.000Z' as IsoDateString,
        deletedAt: null,
      });
      const remote = makeSyncRemoteRecord({
        updatedAt: '2025-03-01T12:00:00.000Z' as IsoDateString,
        deletedAt: '2025-03-01T12:00:00.000Z' as IsoDateString,
      });

      const result = resolveConflict(policy, local, remote);
      expect(result.deletedAt).not.toBeNull();
    });

    it('uses deterministic deviceId tiebreak on same timestamp', () => {
      const policy = getPolicyForEntity('memories');
      const deviceA = '01942e8f-8e3a-7000-8000-aaaaaaaaaaaa' as any;
      const deviceB = '01942e8f-8e3a-7000-8000-bbbbbbbbbbbb' as any;
      const ts = '2025-03-01T12:00:00.000Z' as IsoDateString;

      const local = makeSyncRemoteRecord({
        updatedAt: ts,
        deviceId: deviceA,
      });
      const remote = makeSyncRemoteRecord({
        updatedAt: ts,
        deviceId: deviceB,
      });

      const result = resolveConflict(policy, local, remote);
      // Higher deviceId wins
      expect(result.deviceId).toBe(deviceB);
    });

    it('when both have deletedAt, picks the one with later deletedAt', () => {
      const policy = getPolicyForEntity('conversations');
      const local = makeSyncRemoteRecord({
        updatedAt: '2025-03-01T12:00:00.000Z' as IsoDateString,
        deletedAt: '2025-03-01T12:00:00.000Z' as IsoDateString,
      });
      const remote = makeSyncRemoteRecord({
        updatedAt: '2025-03-01T13:00:00.000Z' as IsoDateString,
        deletedAt: '2025-03-01T13:00:00.000Z' as IsoDateString,
      });

      const result = resolveConflict(policy, local, remote);
      expect(result.deletedAt).toBe('2025-03-01T13:00:00.000Z');
    });
  });
});
