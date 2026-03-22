import { describe, it, expect, beforeEach } from 'vitest';
import {
  enqueueSyncOperation,
  startOperation,
  completeOperation,
  failOperation,
  getPendingOperations,
  getRunningOperations,
} from '@/lib/sync/sync-queue-service';
import { StubSyncOperationRepository, makeIdGen, makeTsGen } from './sync-test-helpers';

describe('sync-queue-service', () => {
  let repo: StubSyncOperationRepository;
  let idGen: ReturnType<typeof makeIdGen>;
  let tsGen: ReturnType<typeof makeTsGen>;

  beforeEach(() => {
    repo = new StubSyncOperationRepository();
    idGen = makeIdGen();
    tsGen = makeTsGen();
  });

  describe('enqueueSyncOperation', () => {
    it('creates operation with status pending', async () => {
      const op = await enqueueSyncOperation(
        { syncOpRepo: repo, idGen, tsGen },
        'push',
        'conversations',
      );

      expect(op.status).toBe('pending');
      expect(op.direction).toBe('push');
      expect(op.entityType).toBe('conversations');
      expect(op.recordsAffected).toBe(0);
      expect(op.completedAt).toBeNull();
      expect(op.error).toBeNull();
    });
  });

  describe('startOperation', () => {
    it('transitions from pending to running', async () => {
      const op = await enqueueSyncOperation(
        { syncOpRepo: repo, idGen, tsGen },
        'pull',
        'messages',
      );
      const running = await startOperation({ syncOpRepo: repo, tsGen }, op.id);
      expect(running.status).toBe('running');
    });

    it('throws if operation is not pending', async () => {
      const op = await enqueueSyncOperation(
        { syncOpRepo: repo, idGen, tsGen },
        'pull',
        'messages',
      );
      await startOperation({ syncOpRepo: repo, tsGen }, op.id);

      await expect(
        startOperation({ syncOpRepo: repo, tsGen }, op.id),
      ).rejects.toThrow();
    });
  });

  describe('completeOperation', () => {
    it('transitions from running to completed', async () => {
      const op = await enqueueSyncOperation(
        { syncOpRepo: repo, idGen, tsGen },
        'push',
        'conversations',
      );
      await startOperation({ syncOpRepo: repo, tsGen }, op.id);
      const completed = await completeOperation(
        { syncOpRepo: repo, tsGen },
        op.id,
        42,
      );

      expect(completed.status).toBe('completed');
      expect(completed.recordsAffected).toBe(42);
      expect(completed.completedAt).not.toBeNull();
    });

    it('throws if operation is not running', async () => {
      const op = await enqueueSyncOperation(
        { syncOpRepo: repo, idGen, tsGen },
        'push',
        'conversations',
      );

      await expect(
        completeOperation({ syncOpRepo: repo, tsGen }, op.id, 0),
      ).rejects.toThrow();
    });
  });

  describe('failOperation', () => {
    it('transitions from running to failed with error message', async () => {
      const op = await enqueueSyncOperation(
        { syncOpRepo: repo, idGen, tsGen },
        'pull',
        'memories',
      );
      await startOperation({ syncOpRepo: repo, tsGen }, op.id);
      const failed = await failOperation(
        { syncOpRepo: repo, tsGen },
        op.id,
        'Network timeout',
      );

      expect(failed.status).toBe('failed');
      expect(failed.error).toBe('Network timeout');
      expect(failed.completedAt).not.toBeNull();
    });

    it('throws if operation is not running', async () => {
      const op = await enqueueSyncOperation(
        { syncOpRepo: repo, idGen, tsGen },
        'pull',
        'memories',
      );

      await expect(
        failOperation({ syncOpRepo: repo, tsGen }, op.id, 'err'),
      ).rejects.toThrow();
    });
  });

  describe('getPendingOperations', () => {
    it('returns only pending operations', async () => {
      const op1 = await enqueueSyncOperation(
        { syncOpRepo: repo, idGen, tsGen },
        'push',
        'conversations',
      );
      const op2 = await enqueueSyncOperation(
        { syncOpRepo: repo, idGen, tsGen },
        'pull',
        'messages',
      );
      await startOperation({ syncOpRepo: repo, tsGen }, op1.id);

      const pending = await getPendingOperations({ syncOpRepo: repo });
      expect(pending).toHaveLength(1);
      expect(pending[0].id).toBe(op2.id);
    });
  });

  describe('getRunningOperations', () => {
    it('returns only running operations', async () => {
      const op1 = await enqueueSyncOperation(
        { syncOpRepo: repo, idGen, tsGen },
        'push',
        'conversations',
      );
      await enqueueSyncOperation(
        { syncOpRepo: repo, idGen, tsGen },
        'pull',
        'messages',
      );
      await startOperation({ syncOpRepo: repo, tsGen }, op1.id);

      const running = await getRunningOperations({ syncOpRepo: repo });
      expect(running).toHaveLength(1);
      expect(running[0].id).toBe(op1.id);
    });
  });
});
