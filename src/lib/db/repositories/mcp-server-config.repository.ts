import type { McpServerConfig } from '@/types';
import { DexieRepository } from './base.repository';
import type { McpServerConfigRepository } from './interfaces';

export class DexieMcpServerConfigRepository
  extends DexieRepository<McpServerConfig>
  implements McpServerConfigRepository
{
  async getByName(name: string): Promise<McpServerConfig | undefined> {
    return this.table.where('name').equals(name).first();
  }

  async getEnabled(): Promise<McpServerConfig[]> {
    return this.table.where('enabled').equals(1).toArray();
  }
}
