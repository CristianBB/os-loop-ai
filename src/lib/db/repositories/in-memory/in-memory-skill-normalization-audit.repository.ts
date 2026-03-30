import type { UUIDv7 } from '@/types';
import type { SkillNormalizationAuditRecord } from '@/types/skill-read-models';
import type { SkillNormalizationAuditRepository } from '../interfaces';
import { InMemoryRepository } from './in-memory-repository';

export class InMemorySkillNormalizationAuditRepository
  extends InMemoryRepository<SkillNormalizationAuditRecord>
  implements SkillNormalizationAuditRepository
{
  async listByWorkspace(workspaceId: string): Promise<SkillNormalizationAuditRecord[]> {
    return [...this.store.values()].filter((r) => r.workspaceId === workspaceId);
  }

  async listByCanonicalDefinitionId(
    canonicalSkillDefinitionId: UUIDv7,
  ): Promise<SkillNormalizationAuditRecord[]> {
    return [...this.store.values()].filter(
      (r) => r.canonicalSkillDefinitionId === canonicalSkillDefinitionId,
    );
  }
}
