import { describe, it, expect, beforeEach } from 'vitest';
import {
  StubAgentDocumentRepository,
  makeAgentSettings,
  makeIdGen as makeSettingsIdGen,
  makeTsGen as makeSettingsTsGen,
} from '../settings/settings-test-helpers';
import { loadSettings, saveSettings, updateSettings } from '@/lib/settings/settings-service';
import { validateSyncPreferences } from '@/lib/settings/settings-validation-service';
import type { AgentSettings, SyncPreferences } from '@/types';

describe('sync settings integration', () => {
  let repo: StubAgentDocumentRepository;
  let idGen: ReturnType<typeof makeSettingsIdGen>;
  let tsGen: ReturnType<typeof makeSettingsTsGen>;

  beforeEach(() => {
    repo = new StubAgentDocumentRepository();
    idGen = makeSettingsIdGen();
    tsGen = makeSettingsTsGen();
  });

  it('default settings include expanded SyncPreferences', async () => {
    const settings = await loadSettings({ agentDocumentRepo: repo, idGen, tsGen });

    expect(settings.syncPreferences.enabled).toBe(false);
    expect(settings.syncPreferences.secretSyncPolicy).toBe('never');
    expect(settings.syncPreferences.syncIntervalMs).toBe(300_000);
    expect(settings.syncPreferences.deviceName).toBeNull();
  });

  it('persists and loads expanded SyncPreferences correctly', async () => {
    const settings = await loadSettings({ agentDocumentRepo: repo, idGen, tsGen });

    const updated = await updateSettings(
      { agentDocumentRepo: repo, idGen, tsGen },
      {
        syncPreferences: {
          enabled: true,
          secretSyncPolicy: 'encrypted_only',
          syncIntervalMs: 60_000,
          deviceName: 'My Laptop',
        },
      },
    );

    expect(updated.syncPreferences.enabled).toBe(true);
    expect(updated.syncPreferences.secretSyncPolicy).toBe('encrypted_only');
    expect(updated.syncPreferences.syncIntervalMs).toBe(60_000);
    expect(updated.syncPreferences.deviceName).toBe('My Laptop');

    // Reload from repo
    const reloaded = await loadSettings({ agentDocumentRepo: repo, idGen, tsGen });
    expect(reloaded.syncPreferences.secretSyncPolicy).toBe('encrypted_only');
  });

  describe('validateSyncPreferences', () => {
    it('rejects syncIntervalMs below minimum', () => {
      const prefs: SyncPreferences = {
        enabled: true,
        secretSyncPolicy: 'never',
        syncIntervalMs: 1000,
        deviceName: null,
      };
      const result = validateSyncPreferences(prefs);
      expect(result.valid).toBe(false);
      expect(result.errors[0]).toMatch(/syncIntervalMs/);
    });

    it('rejects invalid secretSyncPolicy', () => {
      const prefs: SyncPreferences = {
        enabled: true,
        secretSyncPolicy: 'plaintext' as any,
        syncIntervalMs: 60_000,
        deviceName: null,
      };
      const result = validateSyncPreferences(prefs);
      expect(result.valid).toBe(false);
      expect(result.errors[0]).toMatch(/secretSyncPolicy/);
    });

    it('accepts valid sync preferences', () => {
      const prefs: SyncPreferences = {
        enabled: true,
        secretSyncPolicy: 'encrypted_only',
        syncIntervalMs: 60_000,
        deviceName: 'Device',
      };
      const result = validateSyncPreferences(prefs);
      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });
  });

  it('validation rejects settings with invalid sync preferences', async () => {
    const settings = await loadSettings({ agentDocumentRepo: repo, idGen, tsGen });

    await expect(
      saveSettings(
        { agentDocumentRepo: repo, idGen, tsGen },
        {
          ...settings,
          syncPreferences: {
            ...settings.syncPreferences,
            syncIntervalMs: 100,
          },
        },
      ),
    ).rejects.toThrow(/syncIntervalMs/);
  });
});
