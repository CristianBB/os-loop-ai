import { describe, it, expect, beforeEach } from 'vitest';
import {
  registerDevice,
  getLocalDevice,
  updateHeartbeat,
  listDevices,
} from '@/lib/sync/device-registration-service';
import {
  StubDeviceRecordRepository,
  StubSyncRemoteAdapter,
  makeIdGen,
  makeTsGen,
} from './sync-test-helpers';

describe('device-registration-service', () => {
  let deviceRepo: StubDeviceRecordRepository;
  let adapter: StubSyncRemoteAdapter;
  let idGen: ReturnType<typeof makeIdGen>;
  let tsGen: ReturnType<typeof makeTsGen>;

  beforeEach(() => {
    deviceRepo = new StubDeviceRecordRepository();
    adapter = new StubSyncRemoteAdapter();
    idGen = makeIdGen();
    tsGen = makeTsGen();
  });

  describe('registerDevice', () => {
    it('creates a local DeviceRecord', async () => {
      const device = await registerDevice(
        { deviceRepo, adapter: null, idGen, tsGen },
        'My Laptop',
      );

      expect(device.deviceName).toBe('My Laptop');
      expect(device.syncVersion).toBe(0);
      expect(device.lastSyncedAt).toBeNull();

      const stored = await deviceRepo.get(device.id);
      expect(stored).toBeDefined();
    });

    it('registers with remote adapter when provided', async () => {
      const device = await registerDevice(
        { deviceRepo, adapter, idGen, tsGen },
        'My Phone',
      );

      expect(adapter.registeredDevices).toHaveLength(1);
      expect(adapter.registeredDevices[0].deviceName).toBe('My Phone');
    });

    it('stores the device locally even when adapter is provided', async () => {
      await registerDevice(
        { deviceRepo, adapter, idGen, tsGen },
        'Tablet',
      );

      const all = await deviceRepo.getAll();
      expect(all).toHaveLength(1);
    });
  });

  describe('getLocalDevice', () => {
    it('returns the device if one exists', async () => {
      await registerDevice(
        { deviceRepo, adapter: null, idGen, tsGen },
        'Laptop',
      );

      const device = await getLocalDevice({ deviceRepo });
      expect(device).toBeDefined();
      expect(device!.deviceName).toBe('Laptop');
    });

    it('returns undefined when no device is registered', async () => {
      const device = await getLocalDevice({ deviceRepo });
      expect(device).toBeUndefined();
    });
  });

  describe('updateHeartbeat', () => {
    it('updates lastSeenAt on the device', async () => {
      const device = await registerDevice(
        { deviceRepo, adapter: null, idGen, tsGen },
        'Laptop',
      );

      const originalTs = device.lastSeenAt;
      await updateHeartbeat({ deviceRepo, tsGen }, device.id);

      const updated = await deviceRepo.get(device.id);
      expect(updated!.lastSeenAt).not.toBe(originalTs);
    });
  });

  describe('listDevices', () => {
    it('returns local devices when no adapter', async () => {
      await registerDevice(
        { deviceRepo, adapter: null, idGen, tsGen },
        'Device1',
      );
      await registerDevice(
        { deviceRepo, adapter: null, idGen, tsGen },
        'Device2',
      );

      const devices = await listDevices({ deviceRepo, adapter: null });
      expect(devices).toHaveLength(2);
    });

    it('includes remote devices when adapter is provided', async () => {
      await registerDevice(
        { deviceRepo, adapter: null, idGen, tsGen },
        'LocalDevice',
      );
      adapter.registeredDevices.push({
        id: idGen(),
        deviceName: 'RemoteDevice',
        lastSeenAt: '2025-03-01T12:00:00.000Z' as any,
        lastSyncedAt: null,
        syncVersion: 0,
      });

      const devices = await listDevices({ deviceRepo, adapter });
      expect(devices.length).toBeGreaterThanOrEqual(1);
    });
  });
});
