import type {
  UUIDv7,
  DeviceRecord,
  SyncPullRequest,
  SyncPullResponse,
  SyncPushRequest,
  SyncPushResponse,
} from '@/types';

export interface SyncRemoteAdapter {
  pull(request: SyncPullRequest): Promise<SyncPullResponse>;
  push(request: SyncPushRequest): Promise<SyncPushResponse>;
  registerDevice(deviceName: string): Promise<DeviceRecord>;
  updateDeviceHeartbeat(deviceId: UUIDv7): Promise<void>;
  getDevices(): Promise<DeviceRecord[]>;
  removeDevice(deviceId: UUIDv7): Promise<void>;
}

export class HttpSyncRemoteAdapter implements SyncRemoteAdapter {
  constructor(
    private readonly baseUrl: string,
    private readonly getSessionToken: () => string | null,
  ) {}

  private getHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    const token = this.getSessionToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    return headers;
  }

  private async request<T>(url: string, options: RequestInit): Promise<T> {
    const response = await fetch(url, {
      ...options,
      headers: { ...this.getHeaders(), ...(options.headers as Record<string, string> ?? {}) },
    });

    if (!response.ok) {
      if (response.status === 401) {
        throw new Error(`401 Unauthorized: sync request to ${url} failed`);
      }
      throw new Error(`${response.status} Server error: sync request to ${url} failed`);
    }

    return response.json() as Promise<T>;
  }

  async pull(request: SyncPullRequest): Promise<SyncPullResponse> {
    return this.request<SyncPullResponse>(`${this.baseUrl}/api/sync`, {
      method: 'POST',
      body: JSON.stringify({ action: 'pull', payload: request }),
    });
  }

  async push(request: SyncPushRequest): Promise<SyncPushResponse> {
    return this.request<SyncPushResponse>(`${this.baseUrl}/api/sync`, {
      method: 'POST',
      body: JSON.stringify({ action: 'push', payload: request }),
    });
  }

  async registerDevice(deviceName: string): Promise<DeviceRecord> {
    return this.request<DeviceRecord>(`${this.baseUrl}/api/account/devices`, {
      method: 'POST',
      body: JSON.stringify({ deviceName }),
    });
  }

  async updateDeviceHeartbeat(deviceId: UUIDv7): Promise<void> {
    await this.request<void>(`${this.baseUrl}/api/account/devices`, {
      method: 'PATCH',
      body: JSON.stringify({ deviceId, action: 'heartbeat' }),
    });
  }

  async getDevices(): Promise<DeviceRecord[]> {
    return this.request<DeviceRecord[]>(`${this.baseUrl}/api/account/devices`, {
      method: 'GET',
    });
  }

  async removeDevice(deviceId: UUIDv7): Promise<void> {
    await this.request<void>(`${this.baseUrl}/api/account/devices`, {
      method: 'DELETE',
      body: JSON.stringify({ deviceId }),
    });
  }
}

export class NullSyncRemoteAdapter implements SyncRemoteAdapter {
  async pull(_request: SyncPullRequest): Promise<SyncPullResponse> {
    throw new Error('Sync is not enabled: cannot pull');
  }
  async push(_request: SyncPushRequest): Promise<SyncPushResponse> {
    throw new Error('Sync is not enabled: cannot push');
  }
  async registerDevice(_deviceName: string): Promise<DeviceRecord> {
    throw new Error('Sync is not enabled: cannot register device');
  }
  async updateDeviceHeartbeat(_deviceId: UUIDv7): Promise<void> {
    throw new Error('Sync is not enabled: cannot update heartbeat');
  }
  async getDevices(): Promise<DeviceRecord[]> {
    throw new Error('Sync is not enabled: cannot get devices');
  }
  async removeDevice(_deviceId: UUIDv7): Promise<void> {
    throw new Error('Sync is not enabled: cannot remove device');
  }
}
