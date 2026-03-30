import type { UUIDv7, McpCapabilityCacheRecord } from '@/types';
import { DexieRepository } from './base.repository';
import type { McpCapabilityCacheRepository } from './interfaces';

export class DexieMcpCapabilityCacheRepository
  extends DexieRepository<McpCapabilityCacheRecord>
  implements McpCapabilityCacheRepository
{
  async getByServerId(serverId: UUIDv7): Promise<McpCapabilityCacheRecord | undefined> {
    return this.table.where('serverId').equals(serverId).first();
  }

  async deleteByServerId(serverId: UUIDv7): Promise<void> {
    await this.table.where('serverId').equals(serverId).delete();
  }
}
