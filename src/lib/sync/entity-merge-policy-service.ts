import type { EntityMergePolicy, SyncEntityType, SyncRemoteRecord } from '@/types';

const SYNC_ENTITY_TYPES: SyncEntityType[] = [
  'conversations',
  'messages',
  'memories',
  'agentDocuments',
  'skillMetadata',
  'settings',
];

const DEFAULT_POLICIES: EntityMergePolicy[] = SYNC_ENTITY_TYPES.map((entityType) => ({
  entityType,
  strategy: 'last_write_wins' as const,
  conflictHandler: null,
}));

export function getDefaultPolicies(): EntityMergePolicy[] {
  return [...DEFAULT_POLICIES];
}

export function getPolicyForEntity(entityType: SyncEntityType): EntityMergePolicy {
  const policy = DEFAULT_POLICIES.find((p) => p.entityType === entityType);
  if (!policy) {
    throw new Error(`No merge policy found for entity type: ${entityType}`);
  }
  return { ...policy };
}

export function resolveConflict(
  _policy: EntityMergePolicy,
  local: SyncRemoteRecord,
  remote: SyncRemoteRecord,
): SyncRemoteRecord {
  // Tombstone always wins: if one is deleted and the other is not, deleted wins
  if (remote.deletedAt && !local.deletedAt) {
    return remote;
  }
  if (local.deletedAt && !remote.deletedAt) {
    return local;
  }

  // Both deleted or both alive: compare updatedAt
  const localTime = new Date(local.updatedAt).getTime();
  const remoteTime = new Date(remote.updatedAt).getTime();

  if (remoteTime > localTime) {
    return remote;
  }
  if (localTime > remoteTime) {
    return local;
  }

  // Tie: deterministic tiebreak by deviceId
  if (remote.deviceId > local.deviceId) {
    return remote;
  }
  return local;
}
