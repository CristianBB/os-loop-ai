export type { SyncRemoteAdapter } from './sync-adapter';
export { HttpSyncRemoteAdapter, NullSyncRemoteAdapter } from './sync-adapter';

export {
  recordChange,
  getUnsyncedChanges,
  markChangesSynced,
  getLocalSyncVersion,
} from './change-tracking-service';

export {
  getDefaultPolicies,
  getPolicyForEntity,
  resolveConflict,
} from './entity-merge-policy-service';

export {
  shouldSyncSecret,
  validateSyncPayload,
  assertNoPlaintextSecrets,
} from './secret-sync-policy-service';

export {
  enqueueSyncOperation,
  startOperation,
  completeOperation,
  failOperation,
  getPendingOperations,
  getRunningOperations,
} from './sync-queue-service';

export {
  registerDevice,
  getLocalDevice,
  updateHeartbeat,
  listDevices,
} from './device-registration-service';

export { captureSnapshot, compareSnapshots } from './state-snapshot-service';

export { executeSyncCycle, enableSync, disableSync } from './sync-engine';
