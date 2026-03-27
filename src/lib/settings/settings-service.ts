import type { AgentSettings, UUIDv7, IsoDateString } from '@/types';
import { DEFAULT_BRIDGE_CAPABILITY_PREFERENCES } from '@/types';
import type { AgentDocumentRepository } from '@/lib/db/repositories/interfaces';
import { getDefaultBridgeConfig } from '@/lib/bridge/config/bridge-config';
import { validateSettings } from './settings-validation-service';

export interface SettingsServiceDeps {
  agentDocumentRepo: AgentDocumentRepository;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
}

export function getDefaultSettings(idGen: () => UUIDv7, tsGen: () => IsoDateString): AgentSettings {
  const now = tsGen();
  return {
    id: idGen(),
    documentType: 'agent_settings',
    defaultProvider: 'openai',
    model: 'gpt-5.4',
    temperature: 0.7,
    maxTokens: 4096,
    voiceSettings: null,
    compactionThresholds: {
      maxTurns: 50,
      maxTokenBudget: 8000,
      preserveRecentTurns: 10,
    },
    defaultModelPerProvider: {
      openai: 'gpt-5.4',
      gemini: 'gemini-2.5-flash',
      claude: 'claude-sonnet-4-6',
    },
    preferredLanguage: 'en',
    memoryRetrievalLimits: {
      maxResults: 10,
      minRelevanceScore: 0.5,
    },
    syncPreferences: {
      enabled: false,
      secretSyncPolicy: 'never',
      syncIntervalMs: 300_000,
      deviceName: null,
    },
    marketplacePreferences: {
      autoUpdateInstalled: true,
      allowPrerelease: false,
    },
    wakeLockPreference: 'ask_every_time',
    bridgeCapabilityPreferences: { ...DEFAULT_BRIDGE_CAPABILITY_PREFERENCES },
    bridgePort: getDefaultBridgeConfig().configuredPort,
    bridgeConfiguredByUser: false,
    bridgeAutoReconnect: false,
    version: 1,
    createdAt: now,
    updatedAt: now,
  };
}

export async function loadSettings(deps: SettingsServiceDeps): Promise<AgentSettings> {
  const docs = await deps.agentDocumentRepo.getByDocumentType('agent_settings');
  if (docs.length > 0) {
    return docs[0] as AgentSettings;
  }
  const defaults = getDefaultSettings(deps.idGen, deps.tsGen);
  await deps.agentDocumentRepo.put(defaults);
  return defaults;
}

export async function saveSettings(
  deps: SettingsServiceDeps,
  settings: AgentSettings,
): Promise<AgentSettings> {
  const result = validateSettings(settings);
  if (!result.valid) {
    throw new Error(`Invalid settings: ${result.errors.join('; ')}`);
  }
  const updated: AgentSettings = { ...settings, updatedAt: deps.tsGen() };
  await deps.agentDocumentRepo.put(updated);
  return updated;
}

export async function updateSettings(
  deps: SettingsServiceDeps,
  partial: Partial<AgentSettings>,
): Promise<AgentSettings> {
  const current = await loadSettings(deps);
  const merged: AgentSettings = {
    ...current,
    ...partial,
    id: current.id,
    documentType: 'agent_settings',
    compactionThresholds: {
      ...current.compactionThresholds,
      ...(partial.compactionThresholds ?? {}),
    },
    memoryRetrievalLimits: {
      ...current.memoryRetrievalLimits,
      ...(partial.memoryRetrievalLimits ?? {}),
    },
    syncPreferences: {
      ...current.syncPreferences,
      ...(partial.syncPreferences ?? {}),
    },
    marketplacePreferences: {
      ...current.marketplacePreferences,
      ...(partial.marketplacePreferences ?? {}),
    },
    bridgeCapabilityPreferences: {
      ...current.bridgeCapabilityPreferences,
      ...(partial.bridgeCapabilityPreferences ?? {}),
    },
    defaultModelPerProvider: {
      ...current.defaultModelPerProvider,
      ...(partial.defaultModelPerProvider ?? {}),
    },
  };
  return saveSettings(deps, merged);
}
