import 'fake-indexeddb/auto';
import type { IsoDateString, UUIDv7 } from '@/types';

let dbCounter = 0;

export function uniqueDbName(): string {
  return `test-db-${Date.now()}-${++dbCounter}`;
}

export const ts = '2025-01-15T10:30:00.000Z' as IsoDateString;
export const ts2 = '2025-01-16T12:00:00.000Z' as IsoDateString;

export function makeId(suffix = 1): UUIDv7 {
  return `01942e8f-8e3a-7000-8000-${String(suffix).padStart(12, '0')}` as UUIDv7;
}

/**
 * Cross-realm type checks for typed arrays/buffers.
 * fake-indexeddb returns objects from a different JS realm,
 * so `instanceof` fails. These helpers check by constructor name.
 */
export function isFloat32Array(v: unknown): boolean {
  return Object.prototype.toString.call(v) === '[object Float32Array]';
}

export function isArrayBuffer(v: unknown): boolean {
  return Object.prototype.toString.call(v) === '[object ArrayBuffer]';
}

export function isUint8Array(v: unknown): boolean {
  return Object.prototype.toString.call(v) === '[object Uint8Array]';
}
