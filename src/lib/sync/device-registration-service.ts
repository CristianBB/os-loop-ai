import type { UUIDv7, IsoDateString, DeviceRecord } from '@/types';
import type { DeviceRecordRepository } from '@/lib/db/repositories';
import type { SyncRemoteAdapter } from './sync-adapter';

export interface DeviceRegistrationDeps {
  deviceRepo: DeviceRecordRepository;
  adapter: SyncRemoteAdapter | null;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
}

export async function registerDevice(
  deps: DeviceRegistrationDeps,
  deviceName: string,
): Promise<DeviceRecord> {
  const now = deps.tsGen();
  const device: DeviceRecord = {
    id: deps.idGen(),
    deviceName,
    lastSeenAt: now,
    lastSyncedAt: null,
    syncVersion: 0,
  };
  await deps.deviceRepo.put(device);

  if (deps.adapter) {
    await deps.adapter.registerDevice(deviceName);
  }

  return device;
}

export async function getLocalDevice(deps: {
  deviceRepo: DeviceRecordRepository;
}): Promise<DeviceRecord | undefined> {
  const all = await deps.deviceRepo.getAll();
  return all.length > 0 ? all[0] : undefined;
}

export async function updateHeartbeat(
  deps: { deviceRepo: DeviceRecordRepository; tsGen: () => IsoDateString },
  deviceId: UUIDv7,
): Promise<void> {
  const device = await deps.deviceRepo.get(deviceId);
  if (!device) {
    throw new Error(`Device not found: ${deviceId}`);
  }
  await deps.deviceRepo.put({ ...device, lastSeenAt: deps.tsGen() });
}

export async function listDevices(deps: {
  deviceRepo: DeviceRecordRepository;
  adapter: SyncRemoteAdapter | null;
}): Promise<DeviceRecord[]> {
  const localDevices = await deps.deviceRepo.getAll();

  if (deps.adapter) {
    const remoteDevices = await deps.adapter.getDevices();
    // Merge: use remote as authoritative, deduplicate by id
    const idSet = new Set(localDevices.map((d) => d.id));
    const merged = [...localDevices];
    for (const remote of remoteDevices) {
      if (!idSet.has(remote.id)) {
        merged.push(remote);
      }
    }
    return merged;
  }

  return localDevices;
}
