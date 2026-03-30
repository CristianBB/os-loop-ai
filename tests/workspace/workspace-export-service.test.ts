import { describe, it, expect } from 'vitest';
import { serializeBinaryFields } from '@/lib/workspace/workspace-export-service';

describe('workspace-export-service', () => {
  describe('serializeBinaryFields', () => {
    it('serializes ArrayBuffer to base64 marker', () => {
      const buffer = new Uint8Array([1, 2, 3, 4]).buffer;
      const result = serializeBinaryFields({ encryptedValue: buffer });

      expect(result.encryptedValue).toEqual({
        __binary__: true,
        encoding: 'base64',
        data: expect.any(String),
      });
    });

    it('serializes Uint8Array to base64 marker', () => {
      const arr = new Uint8Array([10, 20, 30]);
      const result = serializeBinaryFields({ iv: arr });

      expect(result.iv).toEqual({
        __binary__: true,
        encoding: 'base64',
        data: expect.any(String),
      });
    });

    it('preserves non-binary fields', () => {
      const result = serializeBinaryFields({
        id: 'test-id',
        name: 'test-secret',
        count: 42,
        nested: { foo: 'bar' },
      });

      expect(result.id).toBe('test-id');
      expect(result.name).toBe('test-secret');
      expect(result.count).toBe(42);
      expect(result.nested).toEqual({ foo: 'bar' });
    });

    it('handles nested objects with binary fields', () => {
      const buffer = new Uint8Array([5, 6]).buffer;
      const result = serializeBinaryFields({
        outer: { encryptedValue: buffer },
      });

      const outer = result.outer as Record<string, unknown>;
      expect(outer.encryptedValue).toEqual({
        __binary__: true,
        encoding: 'base64',
        data: expect.any(String),
      });
    });
  });
});
