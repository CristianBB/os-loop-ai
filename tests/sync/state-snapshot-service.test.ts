import { describe, it, expect } from 'vitest';
import {
  captureSnapshot,
  compareSnapshots,
} from '@/lib/sync/state-snapshot-service';
import type { StateSnapshot, IsoDateString, UUIDv7 } from '@/types';
import type { Repository } from '@/lib/db/repositories';

class CountableStubRepo implements Pick<Repository<unknown>, 'count'> {
  constructor(private n: number) {}
  async count(): Promise<number> {
    return this.n;
  }
}

describe('state-snapshot-service', () => {
  describe('captureSnapshot', () => {
    it('produces correct entity counts', async () => {
      const snapshot = await captureSnapshot({
        deviceId: '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7,
        syncVersion: 5,
        entityCounts: {
          conversations: new CountableStubRepo(10) as any,
          messages: new CountableStubRepo(50) as any,
          memories: new CountableStubRepo(20) as any,
          agentDocuments: new CountableStubRepo(8) as any,
          skillMetadata: new CountableStubRepo(3) as any,
          settings: new CountableStubRepo(1) as any,
        },
      });

      expect(snapshot.deviceId).toBe('01942e8f-8e3a-7000-8000-000000000001');
      expect(snapshot.syncVersion).toBe(5);
      expect(snapshot.entities.conversations).toBe(10);
      expect(snapshot.entities.messages).toBe(50);
      expect(snapshot.entities.memories).toBe(20);
      expect(snapshot.entities.agentDocuments).toBe(8);
      expect(snapshot.entities.skillMetadata).toBe(3);
      expect(snapshot.entities.settings).toBe(1);
      expect(snapshot.timestamp).toBeDefined();
    });
  });

  describe('compareSnapshots', () => {
    it('calculates deltas between two snapshots', () => {
      const local: StateSnapshot = {
        deviceId: '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7,
        syncVersion: 5,
        entities: { conversations: 10, messages: 50, memories: 20, agentDocuments: 8, skillMetadata: 3, settings: 1 },
        timestamp: '2025-03-01T12:00:00.000Z' as IsoDateString,
      };
      const remote: StateSnapshot = {
        deviceId: '01942e8f-8e3a-7000-8000-000000000002' as UUIDv7,
        syncVersion: 7,
        entities: { conversations: 12, messages: 55, memories: 18, agentDocuments: 8, skillMetadata: 5, settings: 1 },
        timestamp: '2025-03-01T13:00:00.000Z' as IsoDateString,
      };

      const deltas = compareSnapshots(local, remote);
      expect(deltas.conversations).toBe(2);
      expect(deltas.messages).toBe(5);
      expect(deltas.memories).toBe(-2);
      expect(deltas.agentDocuments).toBe(0);
      expect(deltas.skillMetadata).toBe(2);
      expect(deltas.settings).toBe(0);
    });
  });
});
