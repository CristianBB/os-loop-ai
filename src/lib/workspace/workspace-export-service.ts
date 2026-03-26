import type { AppDatabase } from '@/lib/db/database';
import { SCHEMA_VERSIONS } from '@/lib/db/schema';
import type { WorkspaceArchive } from './workspace-archive-types';

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function isArrayBuffer(value: unknown): value is ArrayBuffer {
  return value instanceof ArrayBuffer;
}

function isUint8Array(value: unknown): value is Uint8Array {
  return value instanceof Uint8Array;
}

export function serializeBinaryFields(record: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(record)) {
    if (isArrayBuffer(value)) {
      result[key] = { __binary__: true, encoding: 'base64', data: arrayBufferToBase64(value) };
    } else if (isUint8Array(value)) {
      result[key] = { __binary__: true, encoding: 'base64', data: arrayBufferToBase64(value.buffer as ArrayBuffer) };
    } else if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      result[key] = serializeBinaryFields(value as Record<string, unknown>);
    } else {
      result[key] = value;
    }
  }
  return result;
}

function getCurrentSchemaVersion(): number {
  return Math.max(...Object.keys(SCHEMA_VERSIONS).map(Number));
}

export async function exportWorkspace(db: AppDatabase, vaultPassphrase: string): Promise<Blob> {
  const tables: Record<string, unknown[]> = {};

  for (const table of db.tables) {
    const rows = await table.toArray();
    tables[table.name] = rows.map((row) =>
      serializeBinaryFields(row as Record<string, unknown>),
    );
  }

  const archive: WorkspaceArchive = {
    formatVersion: 1,
    dbSchemaVersion: getCurrentSchemaVersion(),
    exportedAt: new Date().toISOString(),
    vaultPassphrase,
    tables,
  };

  const json = JSON.stringify(archive);
  const blob = new Blob([json], { type: 'application/json' });

  // Compress with gzip if CompressionStream is available
  if (typeof CompressionStream !== 'undefined') {
    const cs = new CompressionStream('gzip');
    const readable = blob.stream().pipeThrough(cs);
    const compressedResponse = new Response(readable);
    return compressedResponse.blob();
  }

  // Fallback: return uncompressed
  return blob;
}
