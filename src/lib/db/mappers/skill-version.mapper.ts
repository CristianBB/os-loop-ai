import type { SkillVersion } from '@/types/skill-version';
import type { SkillVersionRecord } from '../records/skill-records';

export function toSkillVersionRecord(domain: SkillVersion): SkillVersionRecord {
  return { ...domain };
}

export function fromSkillVersionRecord(record: SkillVersionRecord): SkillVersion {
  return { ...record };
}
