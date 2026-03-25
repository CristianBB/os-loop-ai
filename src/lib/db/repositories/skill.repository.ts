import type { SkillPackage, SkillLifecycleState, SkillSourceType } from '@/types';
import { DexieRepository } from './base.repository';
import type { SkillPackageRepository } from './interfaces';

export class DexieSkillPackageRepository
  extends DexieRepository<SkillPackage>
  implements SkillPackageRepository
{
  async getByLifecycleState(state: SkillLifecycleState): Promise<SkillPackage[]> {
    return this.table.where('lifecycleState').equals(state).toArray();
  }

  async getBySourceType(type: SkillSourceType): Promise<SkillPackage[]> {
    return this.table.where('sourceType').equals(type).toArray();
  }

  async getByAuthorshipOrigin(origin: 'user' | 'agent'): Promise<SkillPackage[]> {
    return this.table.filter((d) => d.authorship.origin === origin).toArray();
  }
}
