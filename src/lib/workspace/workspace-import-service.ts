import type { AppDatabase } from '@/lib/db/database';
import { SCHEMA_VERSIONS } from '@/lib/db/schema';
import type { WorkspaceArchive, ImportResult } from './workspace-archive-types';
import { unlockVault } from '@/lib/vault/vault-unlock-service';

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer as ArrayBuffer;
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

interface BinaryMarker {
  __binary__: true;
  encoding: 'base64';
  data: string;
}

function isBinaryMarker(value: unknown): value is BinaryMarker {
  return (
    value !== null &&
    typeof value === 'object' &&
    (value as Record<string, unknown>).__binary__ === true &&
    (value as Record<string, unknown>).encoding === 'base64' &&
    typeof (value as Record<string, unknown>).data === 'string'
  );
}

const BINARY_ARRAYBUFFER_FIELDS = new Set(['encryptedValue']);
const BINARY_UINT8ARRAY_FIELDS = new Set(['iv']);

export function deserializeBinaryFields(record: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(record)) {
    if (isBinaryMarker(value)) {
      if (BINARY_UINT8ARRAY_FIELDS.has(key)) {
        result[key] = base64ToUint8Array(value.data);
      } else {
        result[key] = base64ToArrayBuffer(value.data);
      }
    } else if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      result[key] = deserializeBinaryFields(value as Record<string, unknown>);
    } else {
      result[key] = value;
    }
  }
  return result;
}

function getCurrentSchemaVersion(): number {
  return Math.max(...Object.keys(SCHEMA_VERSIONS).map(Number));
}

async function decompressBlob(blob: Blob): Promise<string> {
  if (typeof DecompressionStream !== 'undefined') {
    try {
      const ds = new DecompressionStream('gzip');
      const readable = blob.stream().pipeThrough(ds);
      const response = new Response(readable);
      return response.text();
    } catch {
      // If decompression fails, try reading as plain text
    }
  }
  return blob.text();
}

function validateArchive(data: unknown): data is WorkspaceArchive {
  if (data === null || typeof data !== 'object') return false;
  const obj = data as Record<string, unknown>;
  return (
    obj.formatVersion === 1 &&
    typeof obj.dbSchemaVersion === 'number' &&
    typeof obj.vaultPassphrase === 'string' &&
    typeof obj.tables === 'object' &&
    obj.tables !== null
  );
}

export async function importWorkspace(db: AppDatabase, file: File): Promise<ImportResult> {
  const warnings: string[] = [];
  const tablesImported: Record<string, number> = {};

  // Read and decompress
  const blob = new Blob([await file.arrayBuffer()]);
  const text = await decompressBlob(blob);

  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { success: false, tablesImported: {}, warnings: ['Invalid file: could not parse JSON'] };
  }

  if (!validateArchive(data)) {
    return { success: false, tablesImported: {}, warnings: ['Invalid archive format'] };
  }

  const currentVersion = getCurrentSchemaVersion();
  if (data.dbSchemaVersion > currentVersion) {
    return {
      success: false,
      tablesImported: {},
      warnings: [`Archive schema version ${data.dbSchemaVersion} is newer than current version ${currentVersion}. Update the application first.`],
    };
  }

  // Build a set of current table names
  const currentTableNames = new Set(db.tables.map((t) => t.name));

  // Import tables
  for (const [tableName, rows] of Object.entries(data.tables)) {
    if (!currentTableNames.has(tableName)) {
      warnings.push(`Skipped table "${tableName}" — not in current schema`);
      continue;
    }

    const table = db.table(tableName);
    const deserializedRows = (rows as Record<string, unknown>[]).map(deserializeBinaryFields);

    await table.clear();
    if (deserializedRows.length > 0) {
      await table.bulkPut(deserializedRows);
    }
    tablesImported[tableName] = deserializedRows.length;
  }

  // Unlock vault with the archived passphrase
  const secretsTable = db.table('secretRecords');
  const allSecrets = await secretsTable.toArray();
  if (allSecrets.length > 0) {
    try {
      // Create a temporary repo interface to unlock
      const tempRepo = {
        getByName: async (name: string) => allSecrets.find((s: Record<string, unknown>) => s.name === name),
        getAll: async () => allSecrets,
        get: async (id: string) => allSecrets.find((s: Record<string, unknown>) => s.id === id),
        put: async (entity: unknown) => { await secretsTable.put(entity); return (entity as Record<string, unknown>).id as string; },
        bulkPut: async (entities: unknown[]) => { await secretsTable.bulkPut(entities); return entities.map((e) => (e as Record<string, unknown>).id as string); },
        delete: async (id: string) => { await secretsTable.delete(id); },
        count: async () => allSecrets.length,
        clear: async () => { await secretsTable.clear(); },
      };
      await unlockVault(data.vaultPassphrase, tempRepo);
    } catch {
      warnings.push('Could not unlock vault with archived passphrase — secrets may be inaccessible');
    }
  }

  return { success: true, tablesImported, warnings };
}
