import { describe, it, expect, beforeEach } from 'vitest';
import {
  createFilesystemOpenFileHandler,
  FILESYSTEM_OPEN_FILE_MANIFEST,
  createFilesystemOpenDirectoryHandler,
  FILESYSTEM_OPEN_DIRECTORY_MANIFEST,
  createFilesystemReadFileHandler,
  FILESYSTEM_READ_FILE_MANIFEST,
  createFilesystemWriteFileHandler,
  FILESYSTEM_WRITE_FILE_MANIFEST,
} from '@/lib/tools/handlers/runtime';
import type { FileSystemCapabilityProvider, UUIDv7 } from '@/types';
import type { ToolExecutionContext } from '@/lib/tools/tool-handler';

function createMockProvider(): FileSystemCapabilityProvider {
  return {
    openFile: async () => ({ handleId: 'handle-1' as UUIDv7, name: 'test.txt' }),
    openDirectory: async () => ({ handleId: 'handle-2' as UUIDv7, name: 'test-dir' }),
    readFile: async () => ({ content: 'file content', name: 'test.txt' }),
    writeFile: async () => ({ bytesWritten: 12, name: 'test.txt' }),
    listHandles: async () => [],
  };
}

function createContext(): ToolExecutionContext {
  return {
    runId: 'run-1' as UUIDv7,
    executionId: 'exec-1' as UUIDv7,
    policySet: null,
  };
}

describe('Filesystem Tool Handlers', () => {
  let provider: FileSystemCapabilityProvider;
  const skillId = 'skill-1' as UUIDv7;
  const context = createContext();

  beforeEach(() => {
    provider = createMockProvider();
  });

  describe('filesystem_open_file', () => {
    it('has valid manifest', () => {
      expect(FILESYSTEM_OPEN_FILE_MANIFEST.name).toBe('filesystem_open_file');
      expect(FILESYSTEM_OPEN_FILE_MANIFEST.id).toBeTruthy();
      expect(FILESYSTEM_OPEN_FILE_MANIFEST.version).toBe('1.0.0');
    });

    it('calls provider.openFile and returns result', async () => {
      const handler = createFilesystemOpenFileHandler({ provider, skillId });
      const result = await handler.execute({}, context);
      expect(result).toEqual({ handleId: 'handle-1', name: 'test.txt' });
    });
  });

  describe('filesystem_open_directory', () => {
    it('has valid manifest', () => {
      expect(FILESYSTEM_OPEN_DIRECTORY_MANIFEST.name).toBe('filesystem_open_directory');
      expect(FILESYSTEM_OPEN_DIRECTORY_MANIFEST.id).toBeTruthy();
    });

    it('calls provider.openDirectory and returns result', async () => {
      const handler = createFilesystemOpenDirectoryHandler({ provider, skillId });
      const result = await handler.execute({}, context);
      expect(result).toEqual({ handleId: 'handle-2', name: 'test-dir' });
    });
  });

  describe('filesystem_read_file', () => {
    it('has valid manifest with handleId input', () => {
      expect(FILESYSTEM_READ_FILE_MANIFEST.name).toBe('filesystem_read_file');
      const props = FILESYSTEM_READ_FILE_MANIFEST.inputSchema.properties as Record<string, unknown>;
      expect(props).toHaveProperty('handleId');
      const required = FILESYSTEM_READ_FILE_MANIFEST.inputSchema.required as string[];
      expect(required).toContain('handleId');
    });

    it('passes handleId to provider.readFile', async () => {
      let capturedHandleId: string | undefined;
      let capturedSkillId: string | undefined;
      provider.readFile = async (hId, sId) => {
        capturedHandleId = hId;
        capturedSkillId = sId;
        return { content: 'data', name: 'f.txt' };
      };

      const handler = createFilesystemReadFileHandler({ provider, skillId });
      const result = await handler.execute({ handleId: 'h-123' }, context);
      expect(result).toEqual({ content: 'data', name: 'f.txt' });
      expect(capturedHandleId).toBe('h-123');
      expect(capturedSkillId).toBe('skill-1');
    });
  });

  describe('filesystem_write_file', () => {
    it('has valid manifest with handleId and data inputs', () => {
      expect(FILESYSTEM_WRITE_FILE_MANIFEST.name).toBe('filesystem_write_file');
      const props = FILESYSTEM_WRITE_FILE_MANIFEST.inputSchema.properties as Record<string, unknown>;
      expect(props).toHaveProperty('handleId');
      expect(props).toHaveProperty('data');
      const required = FILESYSTEM_WRITE_FILE_MANIFEST.inputSchema.required as string[];
      expect(required).toContain('handleId');
      expect(required).toContain('data');
    });

    it('passes handleId and data to provider.writeFile', async () => {
      let capturedData: string | undefined;
      provider.writeFile = async (_hId, _sId, data) => {
        capturedData = data;
        return { bytesWritten: data.length, name: 'out.txt' };
      };

      const handler = createFilesystemWriteFileHandler({ provider, skillId });
      const result = await handler.execute({ handleId: 'h-456', data: 'hello' }, context);
      expect(result).toEqual({ bytesWritten: 5, name: 'out.txt' });
      expect(capturedData).toBe('hello');
    });
  });

  describe('manifest uniqueness', () => {
    it('all four tools have unique IDs', () => {
      const ids = [
        FILESYSTEM_OPEN_FILE_MANIFEST.id,
        FILESYSTEM_OPEN_DIRECTORY_MANIFEST.id,
        FILESYSTEM_READ_FILE_MANIFEST.id,
        FILESYSTEM_WRITE_FILE_MANIFEST.id,
      ];
      expect(new Set(ids).size).toBe(4);
    });

    it('all four tools have unique names', () => {
      const names = [
        FILESYSTEM_OPEN_FILE_MANIFEST.name,
        FILESYSTEM_OPEN_DIRECTORY_MANIFEST.name,
        FILESYSTEM_READ_FILE_MANIFEST.name,
        FILESYSTEM_WRITE_FILE_MANIFEST.name,
      ];
      expect(new Set(names).size).toBe(4);
    });
  });
});
