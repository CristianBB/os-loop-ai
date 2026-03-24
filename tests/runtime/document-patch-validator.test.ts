import { describe, it, expect } from 'vitest';
import { validateDocumentPatch } from '@/lib/runtime/document-patch-validator';

describe('DocumentPatchValidator', () => {
  describe('agent_settings', () => {
    it('allows patch on an explicitly allowed field', () => {
      const result = validateDocumentPatch('agent_settings', { temperature: 0.9 }, 'agent');
      expect(result.valid).toBe(true);
      expect(result.forbiddenFields).toHaveLength(0);
    });

    it('rejects patch on a forbidden field', () => {
      const result = validateDocumentPatch('agent_settings', { syncPreferences: { enabled: true } }, 'agent');
      expect(result.valid).toBe(false);
      expect(result.forbiddenFields).toContain('syncPreferences');
    });

    it('allows multiple valid fields together', () => {
      const result = validateDocumentPatch('agent_settings', { temperature: 0.5, model: 'gpt-4' }, 'agent');
      expect(result.valid).toBe(true);
    });

    it('rejects when mix of allowed and forbidden fields', () => {
      const result = validateDocumentPatch('agent_settings', { temperature: 0.5, syncPreferences: { enabled: true } }, 'agent');
      expect(result.valid).toBe(false);
      expect(result.forbiddenFields).toContain('syncPreferences');
    });
  });

  describe('policy_set', () => {
    it('allows agent-initiated patches (extensible)', () => {
      const result = validateDocumentPatch('policy_set', { memoryAcceptanceThresholds: {} }, 'agent');
      expect(result.valid).toBe(true);
    });
  });

  describe('identity_definition', () => {
    it('allows traits and roleDefinition', () => {
      const result = validateDocumentPatch('identity_definition', { traits: ['helpful'] }, 'agent');
      expect(result.valid).toBe(true);
    });

    it('allows behavioralAnchors (extensible)', () => {
      const result = validateDocumentPatch('identity_definition', { behavioralAnchors: ['new anchor'] }, 'agent');
      expect(result.valid).toBe(true);
    });

    it('allows arbitrary fields (extensible)', () => {
      const result = validateDocumentPatch('identity_definition', { customField: 'value' }, 'agent');
      expect(result.valid).toBe(true);
    });
  });

  describe('soul_definition', () => {
    it('allows principles and values', () => {
      const result = validateDocumentPatch('soul_definition', { principles: ['Be kind'] }, 'agent');
      expect(result.valid).toBe(true);
    });

    it('allows ethicalBoundaries (extensible)', () => {
      const result = validateDocumentPatch('soul_definition', { ethicalBoundaries: ['Do no harm'] }, 'agent');
      expect(result.valid).toBe(true);
    });

    it('allows arbitrary fields (extensible)', () => {
      const result = validateDocumentPatch('soul_definition', { customTone: 'warm' }, 'agent');
      expect(result.valid).toBe(true);
    });
  });

  describe('user_model (wildcard allowed)', () => {
    it('allows any field with wildcard', () => {
      const result = validateDocumentPatch('user_model', { preferences: { theme: 'dark' }, context: { role: 'admin' } }, 'agent');
      expect(result.valid).toBe(true);
    });
  });

  describe('boot_definition (fully locked)', () => {
    it('rejects all agent-initiated patches', () => {
      const result = validateDocumentPatch('boot_definition', { systemPromptPreamble: 'hacked' }, 'agent');
      expect(result.valid).toBe(false);
    });
  });

  describe('bootstrap_definition (fully locked)', () => {
    it('rejects all agent-initiated patches', () => {
      const result = validateDocumentPatch('bootstrap_definition', { completed: false }, 'agent');
      expect(result.valid).toBe(false);
    });
  });

  describe('user-initiated patches', () => {
    it('bypasses validation for user-initiated patches', () => {
      const result = validateDocumentPatch('policy_set', { memoryAcceptanceThresholds: {} }, 'user');
      expect(result.valid).toBe(true);
    });

    it('bypasses validation on locked document types', () => {
      const result = validateDocumentPatch('boot_definition', { systemPromptPreamble: 'new' }, 'user');
      expect(result.valid).toBe(true);
    });
  });

  describe('edge cases', () => {
    it('empty patch is valid', () => {
      const result = validateDocumentPatch('agent_settings', {}, 'agent');
      expect(result.valid).toBe(true);
    });

    it('agent_profile allows name, bio, avatarUrl, displayPreferences', () => {
      const result = validateDocumentPatch('agent_profile', { name: 'New Name', bio: 'New bio' }, 'agent');
      expect(result.valid).toBe(true);
    });
  });
});
