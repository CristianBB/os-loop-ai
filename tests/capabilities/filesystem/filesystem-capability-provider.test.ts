import { describe, it, expect, beforeEach } from 'vitest';
import { createFileSystemCapabilityProvider, PolicyDeniedError } from '@/lib/capabilities/filesystem/filesystem-capability-provider';
import { createPermissionManager } from '@/lib/capabilities/filesystem/permission-manager';
import { FilesystemHandleMissingError } from '@/lib/capabilities/filesystem/errors';
import { InMemoryFilesystemHandleRepository } from '@/lib/db/repositories/in-memory/in-memory-filesystem-handle.repository';
import type { UUIDv7 } from '@/types';
import type { UnifiedPolicyEngine, PolicyDecision } from '@/lib/policy/types';
import {
  createTestIdGen,
  createTestTsGen,
  createMockEventBus,
  createMockFileHandle,
  createMockDirectoryHandle,
  createMockOpenFilePicker,
  createMockOpenDirectoryPicker,
  resetIdCounter,
} from './filesystem-test-helpers';

function makeAllowAllPolicyEngine(): UnifiedPolicyEngine {
  return {
    evaluate: () => ({ outcome: 'allow', reasonCode: 'default_allow', message: '', matchedRule: '' }) as PolicyDecision,
  };
}

function makeDenyPolicyEngine(targetSkillId: string): UnifiedPolicyEngine {
  return {
    evaluate: (_action, context) => {
      if (context?.skillId === targetSkillId) {
        return { outcome: 'allow', reasonCode: 'owner', message: '', matchedRule: '' } as PolicyDecision;
      }
      return { outcome: 'deny', reasonCode: 'cross_skill_access', message: 'Access denied: skill does not own handle', matchedRule: 'filesystem_skill_access' } as PolicyDecision;
    },
  };
}

describe('FileSystemCapabilityProvider', () => {
  let handleRepo: InMemoryFilesystemHandleRepository;
  let eventBus: ReturnType<typeof createMockEventBus>;
  const idGen = createTestIdGen();
  const tsGen = createTestTsGen();

  beforeEach(() => {
    resetIdCounter();
    handleRepo = new InMemoryFilesystemHandleRepository();
    eventBus = createMockEventBus();
  });

  function createProvider(opts?: {
    fileHandle?: FileSystemFileHandle;
    dirHandle?: FileSystemDirectoryHandle;
    policyEngine?: UnifiedPolicyEngine;
  }) {
    const permissionManager = createPermissionManager({
      eventBus,
      idGen,
      tsGen,
      runId: 'run-1' as UUIDv7,
    });

    const fileHandle = opts?.fileHandle ?? createMockFileHandle('test.txt');
    const dirHandle = opts?.dirHandle ?? createMockDirectoryHandle('test-dir');

    return createFileSystemCapabilityProvider({
      handleRepo,
      permissionManager,
      eventBus,
      idGen,
      tsGen,
      runId: 'run-1' as UUIDv7,
      showOpenFilePicker: createMockOpenFilePicker(fileHandle),
      showDirectoryPicker: createMockOpenDirectoryPicker(dirHandle),
      policyEngine: opts?.policyEngine ?? makeAllowAllPolicyEngine(),
    });
  }

  describe('openFile', () => {
    it('stores handle and returns handleId and name', async () => {
      const provider = createProvider();
      const result = await provider.openFile('skill-a' as UUIDv7);
      expect(result.handleId).toBeTruthy();
      expect(result.name).toBe('test.txt');

      const stored = await handleRepo.get(result.handleId);
      expect(stored).toBeDefined();
      expect(stored!.kind).toBe('file');
      expect(stored!.grantedToSkillIds).toEqual(['skill-a']);
    });
  });

  describe('openDirectory', () => {
    it('stores handle and returns handleId and name', async () => {
      const provider = createProvider();
      const result = await provider.openDirectory('skill-a' as UUIDv7);
      expect(result.handleId).toBeTruthy();
      expect(result.name).toBe('test-dir');

      const stored = await handleRepo.get(result.handleId);
      expect(stored).toBeDefined();
      expect(stored!.kind).toBe('directory');
      expect(stored!.grantedToSkillIds).toEqual(['skill-a']);
    });
  });

  describe('readFile', () => {
    it('reads content of a previously opened file', async () => {
      const fileHandle = createMockFileHandle('data.txt', 'hello world');
      const provider = createProvider({ fileHandle });
      const { handleId } = await provider.openFile('skill-a' as UUIDv7);
      const result = await provider.readFile(handleId, 'skill-a' as UUIDv7);
      expect(result.content).toBe('hello world');
      expect(result.name).toBe('data.txt');
    });

    it('throws FilesystemHandleMissingError for unknown handleId', async () => {
      const provider = createProvider();
      await expect(
        provider.readFile('nonexistent' as UUIDv7, 'skill-a' as UUIDv7),
      ).rejects.toThrow(FilesystemHandleMissingError);
    });

    it('emits filesystem.handle_missing event for unknown handleId', async () => {
      const provider = createProvider();
      try {
        await provider.readFile('nonexistent' as UUIDv7, 'skill-a' as UUIDv7);
      } catch {
        // expected
      }
      const missingEvents = eventBus.emitted.filter((e) => e.type === 'filesystem.handle_missing');
      expect(missingEvents).toHaveLength(1);
      expect(missingEvents[0].payload).toMatchObject({
        handleId: 'nonexistent',
        skillId: 'skill-a',
        operation: 'read',
      });
    });

    it('throws PolicyDeniedError when skill does not own handle', async () => {
      const fileHandle = createMockFileHandle('secret.txt', 'secret');
      const provider = createProvider({ fileHandle, policyEngine: makeDenyPolicyEngine('skill-a') });
      const { handleId } = await provider.openFile('skill-a' as UUIDv7);

      await expect(
        provider.readFile(handleId, 'skill-b' as UUIDv7),
      ).rejects.toThrow(PolicyDeniedError);
    });
  });

  describe('writeFile', () => {
    it('writes data to a previously opened file', async () => {
      const fileHandle = createMockFileHandle('output.txt', '');
      const provider = createProvider({ fileHandle });
      const { handleId } = await provider.openFile('skill-a' as UUIDv7);
      const result = await provider.writeFile(handleId, 'skill-a' as UUIDv7, 'new content');
      expect(result.bytesWritten).toBeGreaterThan(0);
      expect(result.name).toBe('output.txt');
    });

    it('throws FilesystemHandleMissingError for unknown handleId', async () => {
      const provider = createProvider();
      await expect(
        provider.writeFile('nonexistent' as UUIDv7, 'skill-a' as UUIDv7, 'data'),
      ).rejects.toThrow(FilesystemHandleMissingError);
    });

    it('throws PolicyDeniedError when skill does not own handle', async () => {
      const fileHandle = createMockFileHandle('output.txt', '');
      const provider = createProvider({ fileHandle, policyEngine: makeDenyPolicyEngine('skill-a') });
      const { handleId } = await provider.openFile('skill-a' as UUIDv7);

      await expect(
        provider.writeFile(handleId, 'skill-b' as UUIDv7, 'data'),
      ).rejects.toThrow(PolicyDeniedError);
    });
  });

  describe('listHandles', () => {
    it('returns only handles granted to the requesting skill', async () => {
      const fileHandle = createMockFileHandle('a.txt');
      const provider = createProvider({ fileHandle });

      await provider.openFile('skill-a' as UUIDv7);
      await provider.openFile('skill-a' as UUIDv7);

      const handles = await provider.listHandles('skill-a' as UUIDv7);
      expect(handles).toHaveLength(2);
      expect(handles.every((h) => h.name === 'a.txt')).toBe(true);

      const otherHandles = await provider.listHandles('skill-b' as UUIDv7);
      expect(otherHandles).toHaveLength(0);
    });

    it('never exposes raw FileSystemHandle objects', async () => {
      const provider = createProvider();
      await provider.openFile('skill-a' as UUIDv7);

      const handles = await provider.listHandles('skill-a' as UUIDv7);
      for (const h of handles) {
        expect(h).toHaveProperty('id');
        expect(h).toHaveProperty('kind');
        expect(h).toHaveProperty('name');
        expect(h).not.toHaveProperty('handle');
      }
    });
  });

  describe('cross-skill isolation', () => {
    it('skill A cannot read a file opened by skill B', async () => {
      const fileHandle = createMockFileHandle('private.txt', 'secret data');
      const provider = createProvider({ fileHandle, policyEngine: makeDenyPolicyEngine('skill-a') });

      const { handleId } = await provider.openFile('skill-a' as UUIDv7);

      await expect(
        provider.readFile(handleId, 'skill-b' as UUIDv7),
      ).rejects.toThrow(PolicyDeniedError);
    });

    it('skill A cannot write to a file opened by skill B', async () => {
      const fileHandle = createMockFileHandle('private.txt');
      const provider = createProvider({ fileHandle, policyEngine: makeDenyPolicyEngine('skill-a') });

      const { handleId } = await provider.openFile('skill-a' as UUIDv7);

      await expect(
        provider.writeFile(handleId, 'skill-b' as UUIDv7, 'hacked'),
      ).rejects.toThrow(PolicyDeniedError);
    });
  });

  describe('handle persistence and reuse', () => {
    it('opens file, persists, and reuses via same repo', async () => {
      const fileHandle = createMockFileHandle('reusable.txt', 'persisted content');
      const provider1 = createProvider({ fileHandle });
      const { handleId } = await provider1.openFile('skill-a' as UUIDv7);

      // Create a new provider using the same repo (simulating reload)
      const permissionManager = createPermissionManager({
        eventBus,
        idGen,
        tsGen,
        runId: 'run-2' as UUIDv7,
      });
      const provider2 = createFileSystemCapabilityProvider({
        handleRepo,
        permissionManager,
        eventBus,
        idGen,
        tsGen,
        runId: 'run-2' as UUIDv7,
        showOpenFilePicker: async () => { throw new Error('should not be called'); },
        showDirectoryPicker: async () => { throw new Error('should not be called'); },
        policyEngine: makeAllowAllPolicyEngine(),
      });

      const result = await provider2.readFile(handleId, 'skill-a' as UUIDv7);
      expect(result.content).toBe('persisted content');
      expect(result.name).toBe('reusable.txt');
    });
  });
});
