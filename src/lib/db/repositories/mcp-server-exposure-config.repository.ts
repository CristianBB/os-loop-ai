import { DexieRepository } from './base.repository';
import type { McpServerExposureConfig, McpServerExposureConfigRepository } from './interfaces';

export class DexieMcpServerExposureConfigRepository
  extends DexieRepository<McpServerExposureConfig>
  implements McpServerExposureConfigRepository
{
  async getActive(): Promise<McpServerExposureConfig | undefined> {
    return this.table.orderBy('updatedAt').last();
  }
}
