import { describe, it, expect } from 'vitest';
import { createSystemGetOsInfoHandler } from '@/lib/tools/handlers/runtime/system-get-os-info';
import type { ToolExecutionContext } from '@/lib/tools/tool-handler';
import type { UUIDv7 } from '@/types';
import { makeBridgeSystemInfoResponse } from '../bridge-test-helpers';

const ctx: ToolExecutionContext = {
  runId: '01942e8f-0000-7000-8000-000000000001' as UUIDv7,
  executionId: '01942e8f-0000-7000-8000-000000000003' as UUIDv7,
};

describe('system-get-os-info', () => {
  it('returns full system info from bridge when capable', async () => {
    const info = makeBridgeSystemInfoResponse();
    const handler = createSystemGetOsInfoHandler({
      getSystemInfo: async () => info,
      getBrowserOsInfo: () => ({ platform: 'MacIntel', userAgent: 'Mozilla/5.0' }),
      isBridgeCapable: () => true,
    });

    const result = (await handler.execute({}, ctx)) as Record<string, unknown>;

    expect(result.source).toBe('bridge');
    expect(result.os).toEqual(info.os);
    expect(result.shell).toEqual(info.shell);
    expect(result.packageManagers).toHaveLength(2);
  });

  it('falls back to browser detection when bridge not capable', async () => {
    const handler = createSystemGetOsInfoHandler({
      getSystemInfo: async () => { throw new Error('should not be called'); },
      getBrowserOsInfo: () => ({ platform: 'MacIntel', userAgent: 'Mozilla/5.0 (Macintosh)' }),
      isBridgeCapable: () => false,
    });

    const result = (await handler.execute({}, ctx)) as Record<string, unknown>;

    expect(result.source).toBe('browser');
    expect((result.os as Record<string, unknown>).platform).toBe('macos');
    expect(result.packageManagers).toEqual([]);
  });

  it('detects windows from browser info', async () => {
    const handler = createSystemGetOsInfoHandler({
      getSystemInfo: async () => { throw new Error('should not be called'); },
      getBrowserOsInfo: () => ({ platform: 'Win32', userAgent: 'Mozilla/5.0 (Windows NT 10.0)' }),
      isBridgeCapable: () => false,
    });

    const result = (await handler.execute({}, ctx)) as Record<string, unknown>;

    expect((result.os as Record<string, unknown>).platform).toBe('windows');
  });

  it('detects linux from browser info', async () => {
    const handler = createSystemGetOsInfoHandler({
      getSystemInfo: async () => { throw new Error('should not be called'); },
      getBrowserOsInfo: () => ({ platform: 'Linux x86_64', userAgent: 'Mozilla/5.0 (X11; Linux x86_64)' }),
      isBridgeCapable: () => false,
    });

    const result = (await handler.execute({}, ctx)) as Record<string, unknown>;

    expect((result.os as Record<string, unknown>).platform).toBe('linux');
  });

  it('has correct manifest name', () => {
    const handler = createSystemGetOsInfoHandler({
      getSystemInfo: async () => makeBridgeSystemInfoResponse(),
      getBrowserOsInfo: () => ({ platform: 'MacIntel', userAgent: '' }),
      isBridgeCapable: () => false,
    });

    expect(handler.manifest.name).toBe('system_get_os_info');
  });
});
