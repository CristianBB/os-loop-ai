import type { UUIDv7, IsoDateString, McpServerConfig } from '@/types';
import type { McpServerConfigRepository, McpCapabilityCacheRepository } from '@/lib/db/repositories/interfaces';

export interface McpRegistryDeps {
  serverConfigRepo: McpServerConfigRepository;
  capabilityCacheRepo: McpCapabilityCacheRepository;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
}

export type McpServerConfigInput = Omit<McpServerConfig, 'id' | 'createdAt' | 'updatedAt'>;

export interface McpRegistry {
  registerServer(input: McpServerConfigInput): Promise<McpServerConfig>;
  getServer(id: UUIDv7): Promise<McpServerConfig | undefined>;
  getServerByName(name: string): Promise<McpServerConfig | undefined>;
  listServers(): Promise<McpServerConfig[]>;
  getEnabledServers(): Promise<McpServerConfig[]>;
  updateServer(id: UUIDv7, updates: Partial<McpServerConfigInput>): Promise<McpServerConfig>;
  removeServer(id: UUIDv7): Promise<void>;
}

export function createMcpRegistry(deps: McpRegistryDeps): McpRegistry {
  const { serverConfigRepo, capabilityCacheRepo, idGen, tsGen } = deps;

  async function registerServer(input: McpServerConfigInput): Promise<McpServerConfig> {
    const now = tsGen();
    const config: McpServerConfig = {
      ...input,
      id: idGen(),
      createdAt: now,
      updatedAt: now,
    };
    await serverConfigRepo.put(config);
    return config;
  }

  async function getServer(id: UUIDv7): Promise<McpServerConfig | undefined> {
    return serverConfigRepo.get(id);
  }

  async function getServerByName(name: string): Promise<McpServerConfig | undefined> {
    return serverConfigRepo.getByName(name);
  }

  async function listServers(): Promise<McpServerConfig[]> {
    return serverConfigRepo.getAll();
  }

  async function getEnabledServers(): Promise<McpServerConfig[]> {
    return serverConfigRepo.getEnabled();
  }

  async function updateServer(id: UUIDv7, updates: Partial<McpServerConfigInput>): Promise<McpServerConfig> {
    const existing = await serverConfigRepo.get(id);
    if (!existing) {
      throw new Error(`MCP server not found: ${id}`);
    }

    const updated: McpServerConfig = {
      ...existing,
      ...updates,
      id: existing.id,
      createdAt: existing.createdAt,
      updatedAt: tsGen(),
    };
    await serverConfigRepo.put(updated);
    return updated;
  }

  async function removeServer(id: UUIDv7): Promise<void> {
    await capabilityCacheRepo.deleteByServerId(id);
    await serverConfigRepo.delete(id);
  }

  return {
    registerServer,
    getServer,
    getServerByName,
    listServers,
    getEnabledServers,
    updateServer,
    removeServer,
  };
}
