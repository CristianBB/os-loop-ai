import { describe, it, expect, vi } from 'vitest';
import {
  launchBridgeProtocol,
  launchBridge,
  focusBridge,
  openBridgeSettings,
  ensureBridgeServer,
} from '@/lib/bridge/protocol/bridge-protocol-launch';

describe('bridge-protocol-launch', () => {
  function makeSetLocation() {
    return vi.fn<(url: string) => void>();
  }

  describe('launchBridgeProtocol', () => {
    it('calls setLocation with osloop://open', () => {
      const setLocation = makeSetLocation();
      launchBridgeProtocol('open', undefined, { setLocation });
      expect(setLocation).toHaveBeenCalledWith('osloop://open');
    });

    it('calls setLocation with osloop://settings', () => {
      const setLocation = makeSetLocation();
      launchBridgeProtocol('settings', undefined, { setLocation });
      expect(setLocation).toHaveBeenCalledWith('osloop://settings');
    });

    it('calls setLocation with query params', () => {
      const setLocation = makeSetLocation();
      launchBridgeProtocol('ensure-server', { nonce: 'abc' }, { setLocation });
      expect(setLocation).toHaveBeenCalledWith('osloop://ensure-server?nonce=abc');
    });
  });

  describe('launchBridge', () => {
    it('navigates to osloop://open', () => {
      const setLocation = makeSetLocation();
      launchBridge({ setLocation });
      expect(setLocation).toHaveBeenCalledWith('osloop://open');
    });
  });

  describe('focusBridge', () => {
    it('navigates to osloop://focus', () => {
      const setLocation = makeSetLocation();
      focusBridge({ setLocation });
      expect(setLocation).toHaveBeenCalledWith('osloop://focus');
    });
  });

  describe('openBridgeSettings', () => {
    it('navigates to osloop://settings', () => {
      const setLocation = makeSetLocation();
      openBridgeSettings({ setLocation });
      expect(setLocation).toHaveBeenCalledWith('osloop://settings');
    });
  });

  describe('ensureBridgeServer', () => {
    it('navigates to osloop://ensure-server with nonce', () => {
      const setLocation = makeSetLocation();
      ensureBridgeServer('n1', { setLocation });
      expect(setLocation).toHaveBeenCalledWith('osloop://ensure-server?nonce=n1');
    });
  });
});
