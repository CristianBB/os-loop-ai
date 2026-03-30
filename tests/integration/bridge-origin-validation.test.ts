import { describe, it, expect } from 'vitest';
import { BRIDGE_ALLOWED_ORIGINS } from '@/lib/bridge/contracts/protocol';

describe('Bridge Origin Validation', () => {
  describe('Production origins', () => {
    it('accepts https://osloop.ai', () => {
      expect(BRIDGE_ALLOWED_ORIGINS.production).toContain('https://osloop.ai');
    });

    it('accepts https://www.osloop.ai', () => {
      expect(BRIDGE_ALLOWED_ORIGINS.production).toContain('https://www.osloop.ai');
    });

    it('rejects non-osloop domains', () => {
      expect(BRIDGE_ALLOWED_ORIGINS.production).not.toContain('https://evil.com');
      expect(BRIDGE_ALLOWED_ORIGINS.production).not.toContain('https://osloop.ai.evil.com');
    });

    it('rejects http (non-TLS) osloop.ai', () => {
      expect(BRIDGE_ALLOWED_ORIGINS.production).not.toContain('http://osloop.ai');
    });

    it('contains exactly 2 production origins', () => {
      expect(BRIDGE_ALLOWED_ORIGINS.production).toHaveLength(2);
    });
  });

  describe('Development origins', () => {
    it('accepts http://localhost:3000', () => {
      expect(BRIDGE_ALLOWED_ORIGINS.development('http://localhost:3000')).toBe(true);
    });

    it('accepts http://127.0.0.1:5173', () => {
      expect(BRIDGE_ALLOWED_ORIGINS.development('http://127.0.0.1:5173')).toBe(true);
    });

    it('accepts http://localhost without port', () => {
      expect(BRIDGE_ALLOWED_ORIGINS.development('http://localhost')).toBe(true);
    });

    it('accepts http://127.0.0.1 without port', () => {
      expect(BRIDGE_ALLOWED_ORIGINS.development('http://127.0.0.1')).toBe(true);
    });

    it('accepts https://localhost:3000 (local dev with TLS)', () => {
      // The regex uses https? so HTTPS is accepted — this supports mkcert local dev
      expect(BRIDGE_ALLOWED_ORIGINS.development('https://localhost:3000')).toBe(true);
    });

    it('rejects LAN IPs', () => {
      expect(BRIDGE_ALLOWED_ORIGINS.development('http://192.168.1.1:3000')).toBe(false);
      expect(BRIDGE_ALLOWED_ORIGINS.development('http://10.0.0.1:3000')).toBe(false);
      expect(BRIDGE_ALLOWED_ORIGINS.development('http://172.16.0.1:3000')).toBe(false);
    });

    it('rejects external domains', () => {
      expect(BRIDGE_ALLOWED_ORIGINS.development('http://example.com:3000')).toBe(false);
      expect(BRIDGE_ALLOWED_ORIGINS.development('https://osloop.ai')).toBe(false);
    });

    it('rejects localhost with path', () => {
      // Origin should not contain paths
      expect(BRIDGE_ALLOWED_ORIGINS.development('http://localhost:3000/api')).toBe(false);
    });

    it('rejects empty string', () => {
      expect(BRIDGE_ALLOWED_ORIGINS.development('')).toBe(false);
    });
  });
});
