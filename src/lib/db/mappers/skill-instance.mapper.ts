import type { SkillInstance } from '@/types/skill-instance';
import type { SkillInstanceRecord } from '../records/skill-records';

export function toSkillInstanceRecord(domain: SkillInstance): SkillInstanceRecord {
  return { ...domain };
}

export function fromSkillInstanceRecord(record: SkillInstanceRecord): SkillInstance {
  return { ...record };
}
