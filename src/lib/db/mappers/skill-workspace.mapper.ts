import type { SkillWorkspace } from '@/types/skill-workspace';
import type { SkillWorkspaceArtifact } from '@/types/skill-workspace';
import type { SkillWorkspaceApprovalRef } from '@/types/skill-workspace';
import type {
  SkillWorkspaceRecord,
  SkillWorkspaceArtifactRecord,
  SkillWorkspaceApprovalRefRecord,
} from '../records/skill-workspace-records';

export function toSkillWorkspaceRecord(domain: SkillWorkspace): SkillWorkspaceRecord {
  return { ...domain };
}

export function fromSkillWorkspaceRecord(record: SkillWorkspaceRecord): SkillWorkspace {
  return { ...record };
}

export function toSkillWorkspaceArtifactRecord(domain: SkillWorkspaceArtifact): SkillWorkspaceArtifactRecord {
  return { ...domain };
}

export function fromSkillWorkspaceArtifactRecord(record: SkillWorkspaceArtifactRecord): SkillWorkspaceArtifact {
  return { ...record };
}

export function toSkillWorkspaceApprovalRefRecord(domain: SkillWorkspaceApprovalRef): SkillWorkspaceApprovalRefRecord {
  return { ...domain };
}

export function fromSkillWorkspaceApprovalRefRecord(record: SkillWorkspaceApprovalRefRecord): SkillWorkspaceApprovalRef {
  return { ...record };
}
