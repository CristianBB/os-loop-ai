import type {
  AgentDocument,
  AgentDocumentType,
  AgentSettings,
  UUIDv7,
  IsoDateString,
} from '@/types';
import type { AgentDocumentRepository } from '@/lib/db/repositories/interfaces';

let idCounter = 5000;
export function settingsId(): UUIDv7 {
  return `01942e8f-8e3a-7000-8000-${String(++idCounter).padStart(12, '0')}` as UUIDv7;
}

export function makeIdGen(): () => UUIDv7 {
  let c = 6000;
  return () => `01942e8f-8e3a-7000-8000-${String(++c).padStart(12, '0')}` as UUIDv7;
}

let tsCounter = 0;
export function makeTsGen(): () => IsoDateString {
  tsCounter = 0;
  return () => `2025-02-01T12:00:${String(tsCounter++).padStart(2, '0')}.000Z` as IsoDateString;
}

export function makeAgentSettings(overrides?: Partial<AgentSettings>): AgentSettings {
  const now = '2025-02-01T12:00:00.000Z' as IsoDateString;
  return {
    id: settingsId(),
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
      gemini: 'gemini-2.5-pro',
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
    bridgeCapabilityPreferences: {
      mcp: 'auto',
      awake: 'auto',
      scheduler: 'auto',
      filesystem: 'auto',
    },
    bridgePort: 47832,
    bridgeConfiguredByUser: false,
    bridgeAutoReconnect: false,
    version: 1,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

export class StubAgentDocumentRepository implements AgentDocumentRepository {
  private store = new Map<string, AgentDocument>();

  async get(id: string): Promise<AgentDocument | undefined> {
    return this.store.get(id);
  }
  async getAll(): Promise<AgentDocument[]> {
    return [...this.store.values()];
  }
  async put(entity: AgentDocument): Promise<string> {
    this.store.set(entity.id, entity);
    return entity.id;
  }
  async bulkPut(entities: AgentDocument[]): Promise<string[]> {
    return Promise.all(entities.map((e) => this.put(e)));
  }
  async delete(id: string): Promise<void> {
    this.store.delete(id);
  }
  async count(): Promise<number> {
    return this.store.size;
  }
  async clear(): Promise<void> {
    this.store.clear();
  }
  async getByDocumentType(type: AgentDocumentType): Promise<AgentDocument[]> {
    return [...this.store.values()].filter((d) => d.documentType === type);
  }
}
