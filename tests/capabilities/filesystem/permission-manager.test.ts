import { describe, it, expect, beforeEach } from 'vitest';
import { createPermissionManager } from '@/lib/capabilities/filesystem/permission-manager';
import { FilesystemPermissionRequiredError } from '@/lib/capabilities/filesystem/errors';
import type { UUIDv7 } from '@/types';
import {
  createTestIdGen,
  createTestTsGen,
  createMockEventBus,
  createMockFileHandle,
  resetIdCounter,
} from './filesystem-test-helpers';

describe('PermissionManager', () => {
  const idGen = createTestIdGen();
  const tsGen = createTestTsGen();
  let eventBus: ReturnType<typeof createMockEventBus>;

  beforeEach(() => {
    resetIdCounter();
    eventBus = createMockEventBus();
  });

  function createManager() {
    return createPermissionManager({
      eventBus,
      idGen,
      tsGen,
      runId: 'run-1' as UUIDv7,
    });
  }

  describe('queryPermission', () => {
    it('returns granted when handle has permission', async () => {
      const handle = createMockFileHandle('test.txt', 'content', 'granted');
      const manager = createManager();
      const status = await manager.queryPermission(handle, 'read');
      expect(status).toBe('granted');
    });

    it('returns prompt when permission not yet granted', async () => {
      const handle = createMockFileHandle('test.txt', 'content', 'prompt');
      const manager = createManager();
      const status = await manager.queryPermission(handle, 'read');
      expect(status).toBe('prompt');
    });

    it('returns denied when permission is denied', async () => {
      const handle = createMockFileHandle('test.txt', 'content', 'denied');
      const manager = createManager();
      const status = await manager.queryPermission(handle, 'readwrite');
      expect(status).toBe('denied');
    });
  });

  describe('requestPermission', () => {
    it('returns the result of requestPermission on the handle', async () => {
      const handle = createMockFileHandle('test.txt', 'content', 'granted');
      const manager = createManager();
      const status = await manager.requestPermission(handle, 'read');
      expect(status).toBe('granted');
    });
  });

  describe('ensurePermission', () => {
    it('succeeds silently when permission is already granted', async () => {
      const handle = createMockFileHandle('test.txt', 'content', 'granted');
      const manager = createManager();
      await expect(manager.ensurePermission(handle, 'read')).resolves.toBeUndefined();
    });

    it('throws FilesystemPermissionRequiredError when denied', async () => {
      const handle = createMockFileHandle('test.txt', 'content', 'denied');
      const manager = createManager();
      await expect(manager.ensurePermission(handle, 'read')).rejects.toThrow(
        FilesystemPermissionRequiredError,
      );
    });

    it('emits filesystem.permission_required event when permission denied', async () => {
      const handle = createMockFileHandle('test.txt', 'content', 'denied');
      const manager = createManager();
      try {
        await manager.ensurePermission(handle, 'read');
      } catch {
        // expected
      }
      const fsEvents = eventBus.emitted.filter((e) => e.type === 'filesystem.permission_required');
      expect(fsEvents).toHaveLength(1);
      expect(fsEvents[0].payload).toMatchObject({
        handleName: 'test.txt',
        mode: 'read',
      });
    });

    it('succeeds when permission upgrades from prompt to granted on request', async () => {
      const handle = createMockFileHandle('test.txt', 'content', 'prompt');
      // Override: queryPermission returns prompt, requestPermission returns granted
      handle.queryPermission = async () => 'prompt';
      handle.requestPermission = async () => 'granted';
      const manager = createManager();
      await expect(manager.ensurePermission(handle, 'readwrite')).resolves.toBeUndefined();
    });
  });
});
