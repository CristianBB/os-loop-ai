import { describe, expect, it } from 'vitest';
import {
  BRIDGE_DEFAULT_PORT,
  buildBridgeHealthUrl,
  buildBridgeHandshakeUrl,
  buildBridgeRefreshUrl,
  createBridgeConfig,
  getDefaultBridgeConfig,
} from '@/lib/bridge/config/bridge-config';

describe('bridge-config', () => {
  it('defaults configuredPort to 47832', () => {
    expect(BRIDGE_DEFAULT_PORT).toBe(47832);
    expect(getDefaultBridgeConfig()).toEqual({ configuredPort: 47832 });
  });

  it('reuses a persisted configuredPort', () => {
    expect(createBridgeConfig({ configuredPort: 49001 })).toEqual({ configuredPort: 49001 });
  });

  it('builds the exact health URL from configuredPort', () => {
    expect(buildBridgeHealthUrl(49001)).toBe('http://127.0.0.1:49001/api/v1/health');
  });

  it('builds the exact handshake URL from configuredPort', () => {
    expect(buildBridgeHandshakeUrl(49001)).toBe('http://127.0.0.1:49001/api/v1/session/handshake');
  });

  it('builds the exact refresh URL from configuredPort', () => {
    expect(buildBridgeRefreshUrl(49001)).toBe('http://127.0.0.1:49001/api/v1/session/refresh');
  });

  it('rejects a non-integer configuredPort', () => {
    expect(() => createBridgeConfig({ configuredPort: 47832.5 })).toThrow(
      'configuredPort must be an integer',
    );
  });

  it('rejects a configuredPort below 1024', () => {
    expect(() => createBridgeConfig({ configuredPort: 80 })).toThrow(
      'configuredPort must be between 1024 and 65535',
    );
  });

  it('rejects a configuredPort above 65535', () => {
    expect(() => createBridgeConfig({ configuredPort: 70000 })).toThrow(
      'configuredPort must be between 1024 and 65535',
    );
  });
});
