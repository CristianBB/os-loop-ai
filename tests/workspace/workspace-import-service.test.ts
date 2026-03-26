import { describe, it, expect } from 'vitest';
import { deserializeBinaryFields } from '@/lib/workspace/workspace-import-service';
import { serializeBinaryFields } from '@/lib/workspace/workspace-export-service';

describe('workspace-import-service', () => {
  describe('deserializeBinaryFields', () => {
    it('deserializes base64 marker for encryptedValue to ArrayBuffer', () => {
      const original = new Uint8Array([1, 2, 3, 4]).buffer;
      const serialized = serializeBinaryFields({ encryptedValue: original });
      const deserialized = deserializeBinaryFields(serialized);

      expect(deserialized.encryptedValue).toBeInstanceOf(ArrayBuffer);
      const view = new Uint8Array(deserialized.encryptedValue as ArrayBuffer);
      expect(Array.from(view)).toEqual([1, 2, 3, 4]);
    });

    it('deserializes base64 marker for iv to Uint8Array', () => {
      const original = new Uint8Array([10, 20, 30]);
      const serialized = serializeBinaryFields({ iv: original });
      const deserialized = deserializeBinaryFields(serialized);

      expect(deserialized.iv).toBeInstanceOf(Uint8Array);
      expect(Array.from(deserialized.iv as Uint8Array)).toEqual([10, 20, 30]);
    });

    it('preserves non-binary fields', () => {
      const result = deserializeBinaryFields({
        id: 'test-id',
        name: 'test-secret',
        count: 42,
      });

      expect(result.id).toBe('test-id');
      expect(result.name).toBe('test-secret');
      expect(result.count).toBe(42);
    });

    it('round-trips binary data correctly', () => {
      const original = {
        id: 'secret-1',
        name: '__vault_salt__',
        encryptedValue: new Uint8Array([100, 200, 255, 0, 128]).buffer,
        iv: new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]),
      };

      const serialized = serializeBinaryFields(original as unknown as Record<string, unknown>);
      const deserialized = deserializeBinaryFields(serialized);

      expect(deserialized.id).toBe('secret-1');
      expect(deserialized.name).toBe('__vault_salt__');

      const encBuf = new Uint8Array(deserialized.encryptedValue as ArrayBuffer);
      expect(Array.from(encBuf)).toEqual([100, 200, 255, 0, 128]);

      const ivArr = deserialized.iv as Uint8Array;
      expect(Array.from(ivArr)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    });
  });
});
