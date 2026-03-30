import type { SkillNormalizationAuditRecord } from '@/types/skill-read-models';
import type { SkillNormalizationAuditRecordRow } from '../records/skill-records';

export function toSkillNormalizationAuditRecordRow(
  domain: SkillNormalizationAuditRecord,
): SkillNormalizationAuditRecordRow {
  return { ...domain };
}

export function fromSkillNormalizationAuditRecordRow(
  record: SkillNormalizationAuditRecordRow,
): SkillNormalizationAuditRecord {
  return { ...record };
}
