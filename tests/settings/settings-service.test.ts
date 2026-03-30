import { describe, it, expect, beforeEach } from 'vitest';
import {
  loadSettings,
  saveSettings,
  updateSettings,
  getDefaultSettings,
} from '@/lib/settings/settings-service';
import {
  StubAgentDocumentRepository,
  makeIdGen,
  makeTsGen,
  makeAgentSettings,
} from './settings-test-helpers';
import type { AgentDocumentRepository } from '@/lib/db/repositories/interfaces';
import type { UUIDv7, IsoDateString } from '@/types';

describe('settings-service', () => {
  let repo: AgentDocumentRepository;
  let idGen: () => UUIDv7;
  let tsGen: () => IsoDateString;

  beforeEach(() => {
    repo = new StubAgentDocumentRepository();
    idGen = makeIdGen();
    tsGen = makeTsGen();
  });

  const deps = () => ({ agentDocumentRepo: repo, idGen, tsGen });

  describe('getDefaultSettings', () => {
    it('returns settings with sensible defaults', () => {
      const settings = getDefaultSettings(idGen, tsGen);
      expect(settings.documentType).toBe('agent_settings');
      expect(settings.defaultProvider).toBe('openai');
      expect(settings.model).toBe('gpt-5.4');
      expect(settings.temperature).toBe(0.7);
      expect(settings.maxTokens).toBe(4096);
      expect(settings.compactionThresholds.maxTurns).toBeGreaterThan(0);
      expect(settings.memoryRetrievalLimits.maxResults).toBeGreaterThan(0);
      expect(settings.preferredLanguage).toBe('en');
      expect(settings.syncPreferences.enabled).toBe(false);
      expect(settings.marketplacePreferences.autoUpdateInstalled).toBe(true);
    });

    it('defaults bridgePort to 47832', () => {
      const settings = getDefaultSettings(idGen, tsGen);
      expect(settings.bridgePort).toBe(47832);
    });
  });

  describe('loadSettings', () => {
    it('returns defaults when no settings exist', async () => {
      const settings = await loadSettings(deps());
      expect(settings.documentType).toBe('agent_settings');
      expect(settings.defaultProvider).toBe('openai');
      expect(settings.model).toBe('gpt-5.4');
    });

    it('returns persisted settings when they exist', async () => {
      const existing = makeAgentSettings({ defaultProvider: 'gemini', model: 'gemini-2.5-pro' });
      await repo.put(existing);

      const settings = await loadSettings(deps());
      expect(settings.defaultProvider).toBe('gemini');
      expect(settings.model).toBe('gemini-2.5-pro');
      expect(settings.id).toBe(existing.id);
    });
  });

  describe('saveSettings', () => {
    it('persists and returns updated settings', async () => {
      const settings = makeAgentSettings();
      const saved = await saveSettings(deps(), settings);
      expect(saved.id).toBe(settings.id);

      const loaded = await loadSettings(deps());
      expect(loaded.defaultProvider).toBe(settings.defaultProvider);
    });

    it('rejects settings with invalid provider', async () => {
      const settings = makeAgentSettings({ defaultProvider: 'invalid-vendor' });
      await expect(saveSettings(deps(), settings)).rejects.toThrow();
    });

    it('rejects settings with invalid compaction thresholds', async () => {
      const settings = makeAgentSettings({
        compactionThresholds: { maxTurns: -1, maxTokenBudget: 8000, preserveRecentTurns: 10 },
      });
      await expect(saveSettings(deps(), settings)).rejects.toThrow();
    });

    it('rejects settings with bridgePort below 1024', async () => {
      const settings = makeAgentSettings({ bridgePort: 80 });
      await expect(saveSettings(deps(), settings)).rejects.toThrow();
    });

    it('rejects settings with bridgePort above 65535', async () => {
      const settings = makeAgentSettings({ bridgePort: 99999 });
      await expect(saveSettings(deps(), settings)).rejects.toThrow();
    });

    it('rejects settings with non-integer bridgePort', async () => {
      const settings = makeAgentSettings({ bridgePort: 47832.5 });
      await expect(saveSettings(deps(), settings)).rejects.toThrow();
    });

    it('rejects settings with invalid memory limits', async () => {
      const settings = makeAgentSettings({
        memoryRetrievalLimits: { maxResults: 0, minRelevanceScore: 0.5 },
      });
      await expect(saveSettings(deps(), settings)).rejects.toThrow();
    });
  });

  describe('updateSettings', () => {
    it('merges partial into existing settings', async () => {
      const existing = makeAgentSettings();
      await repo.put(existing);

      const updated = await updateSettings(deps(), { preferredLanguage: 'es' });
      expect(updated.preferredLanguage).toBe('es');
      expect(updated.defaultProvider).toBe(existing.defaultProvider);
    });

    it('validates merged result', async () => {
      const existing = makeAgentSettings();
      await repo.put(existing);

      await expect(
        updateSettings(deps(), { defaultProvider: 'bad-vendor' }),
      ).rejects.toThrow();
    });

    it('changing default provider updates persisted state', async () => {
      const existing = makeAgentSettings({ defaultProvider: 'openai' });
      await repo.put(existing);

      await updateSettings(deps(), { defaultProvider: 'gemini' });

      const reloaded = await loadSettings(deps());
      expect(reloaded.defaultProvider).toBe('gemini');
    });
  });
});
