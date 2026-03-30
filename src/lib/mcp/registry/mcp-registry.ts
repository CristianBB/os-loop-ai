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

export class DuplicateMcpServerUrlError extends Error {
  readonly url: string;
  readonly existingServerId: UUIDv7;
  readonly existingServerName: string;

  constructor(url: string, existingServer: McpServerConfig) {
    super(`MCP server URL already configured: ${url}`);
    this.name = 'DuplicateMcpServerUrlError';
    this.url = url;
    this.existingServerId = existingServer.id;
    this.existingServerName = existingServer.name;
  }
}

function normalizeMcpServerUrl(url: string): string {
  const parsed = new URL(url.trim());

  if (
    (parsed.protocol === 'http:' && parsed.port === '80')
    || (parsed.protocol === 'https:' && parsed.port === '443')
  ) {
    parsed.port = '';
  }

  if (parsed.pathname !== '/') {
    parsed.pathname = parsed.pathname.replace(/\/+$/, '');
  }

  parsed.hash = '';
  return parsed.toString();
}

export function createMcpRegistry(deps: McpRegistryDeps): McpRegistry {
  const { serverConfigRepo, capabilityCacheRepo, idGen, tsGen } = deps;

  async function assertUniqueUrl(url: string, excludeId?: UUIDv7): Promise<void> {
    const normalizedUrl = normalizeMcpServerUrl(url);
    const servers = await serverConfigRepo.getAll();
    const duplicate = servers.find((server) => {
      if (excludeId && server.id === excludeId) return false;
      return normalizeMcpServerUrl(server.url) === normalizedUrl;
    });

    if (duplicate) {
      throw new DuplicateMcpServerUrlError(url, duplicate);
    }
  }

  async function registerServer(input: McpServerConfigInput): Promise<McpServerConfig> {
    await assertUniqueUrl(input.url);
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

    if (updates.url !== undefined) {
      await assertUniqueUrl(updates.url, id);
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
