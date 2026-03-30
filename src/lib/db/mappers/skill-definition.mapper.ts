import type { SkillDefinition } from '@/types/skill-definition';
import type { SkillDefinitionRecord } from '../records/skill-records';

export function toSkillDefinitionRecord(domain: SkillDefinition): SkillDefinitionRecord {
  return { ...domain };
}

export function fromSkillDefinitionRecord(record: SkillDefinitionRecord): SkillDefinition {
  return { ...record };
}
