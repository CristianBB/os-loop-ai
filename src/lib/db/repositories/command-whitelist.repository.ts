import type { CommandWhitelistEntry } from '@/types';
import { DexieRepository } from './base.repository';
import type { CommandWhitelistRepository } from './interfaces';

export class DexieCommandWhitelistRepository
  extends DexieRepository<CommandWhitelistEntry>
  implements CommandWhitelistRepository
{
  async getByCommand(command: string): Promise<CommandWhitelistEntry | undefined> {
    return this.table.where('command').equals(command).first();
  }
}
