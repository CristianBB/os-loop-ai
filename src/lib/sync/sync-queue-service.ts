import type {
  UUIDv7,
  IsoDateString,
  SyncOperation,
  SyncDirection,
  SyncStatus,
} from '@/types';
import type { SyncOperationRepository } from '@/lib/db/repositories';

export interface SyncQueueDeps {
  syncOpRepo: SyncOperationRepository;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
}

export interface SyncQueueMutateDeps {
  syncOpRepo: SyncOperationRepository;
  tsGen: () => IsoDateString;
}

export async function enqueueSyncOperation(
  deps: SyncQueueDeps,
  direction: SyncDirection,
  entityType: string,
): Promise<SyncOperation> {
  const op: SyncOperation = {
    id: deps.idGen(),
    direction,
    entityType,
    status: 'pending',
    recordsAffected: 0,
    startedAt: deps.tsGen(),
    completedAt: null,
    error: null,
  };
  await deps.syncOpRepo.put(op);
  return op;
}

export async function startOperation(
  deps: SyncQueueMutateDeps,
  operationId: UUIDv7,
): Promise<SyncOperation> {
  const op = await deps.syncOpRepo.get(operationId);
  if (!op) throw new Error(`Sync operation not found: ${operationId}`);
  if (op.status !== 'pending') {
    throw new Error(`Cannot start operation in status "${op.status}": expected "pending"`);
  }
  const updated: SyncOperation = { ...op, status: 'running' };
  await deps.syncOpRepo.put(updated);
  return updated;
}

export async function completeOperation(
  deps: SyncQueueMutateDeps,
  operationId: UUIDv7,
  recordsAffected: number,
): Promise<SyncOperation> {
  const op = await deps.syncOpRepo.get(operationId);
  if (!op) throw new Error(`Sync operation not found: ${operationId}`);
  if (op.status !== 'running') {
    throw new Error(`Cannot complete operation in status "${op.status}": expected "running"`);
  }
  const updated: SyncOperation = {
    ...op,
    status: 'completed',
    recordsAffected,
    completedAt: deps.tsGen(),
  };
  await deps.syncOpRepo.put(updated);
  return updated;
}

export async function failOperation(
  deps: SyncQueueMutateDeps,
  operationId: UUIDv7,
  error: string,
): Promise<SyncOperation> {
  const op = await deps.syncOpRepo.get(operationId);
  if (!op) throw new Error(`Sync operation not found: ${operationId}`);
  if (op.status !== 'running') {
    throw new Error(`Cannot fail operation in status "${op.status}": expected "running"`);
  }
  const updated: SyncOperation = {
    ...op,
    status: 'failed',
    error,
    completedAt: deps.tsGen(),
  };
  await deps.syncOpRepo.put(updated);
  return updated;
}

export async function getPendingOperations(deps: {
  syncOpRepo: SyncOperationRepository;
}): Promise<SyncOperation[]> {
  return deps.syncOpRepo.getByStatus('pending');
}

export async function getRunningOperations(deps: {
  syncOpRepo: SyncOperationRepository;
}): Promise<SyncOperation[]> {
  return deps.syncOpRepo.getByStatus('running');
}
