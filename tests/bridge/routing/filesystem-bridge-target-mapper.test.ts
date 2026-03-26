import { describe, it, expect } from 'vitest';
import { mapBridgeTargetToHandle, mapBrowserHandleToSource } from '@/lib/capabilities/filesystem/bridge-target-mapper';
import type { BridgeFilesystemTarget } from '@/lib/bridge/contracts';
import type { UUIDv7 } from '@/types';

let counter = 0;
function idGen(): UUIDv7 {
  return `01942e8f-0000-7000-8000-${String(++counter).padStart(12, '0')}` as UUIDv7;
}

describe('bridge-target-mapper', () => {
  describe('mapBridgeTargetToHandle', () => {
    it('maps a file target to a handle source record', () => {
      const target: BridgeFilesystemTarget = {
        id: 'target-001',
        kind: 'file',
        name: 'readme.md',
        pathHint: '/home/user/readme.md',
        writable: true,
      };

      const record = mapBridgeTargetToHandle(target, idGen);

      expect(record.source).toBe('bridge');
      expect(record.bridgeTargetId).toBe('target-001');
      expect(record.kind).toBe('file');
      expect(record.name).toBe('readme.md');
      expect(record.handleId).toBeTruthy();
    });

    it('maps a directory target', () => {
      const target: BridgeFilesystemTarget = {
        id: 'target-002',
        kind: 'directory',
        name: 'src',
        pathHint: '/home/user/src',
        writable: false,
      };

      const record = mapBridgeTargetToHandle(target, idGen);

      expect(record.kind).toBe('directory');
      expect(record.bridgeTargetId).toBe('target-002');
    });
  });

  describe('mapBrowserHandleToSource', () => {
    it('creates a browser source record', () => {
      const handleId = '01942e8f-0000-7000-8000-000000000099' as UUIDv7;
      const record = mapBrowserHandleToSource(handleId, 'file', 'test.txt');

      expect(record.source).toBe('browser');
      expect(record.handleId).toBe(handleId);
      expect(record.kind).toBe('file');
      expect(record.name).toBe('test.txt');
      expect(record.bridgeTargetId).toBeUndefined();
    });
  });
});
