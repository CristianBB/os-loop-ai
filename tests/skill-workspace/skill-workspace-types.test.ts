import { describe, it, expectTypeOf } from 'vitest';
import type { IsoDateString, UUIDv7, Timestamped } from '@/types';
import type {
  SkillWorkspace,
  SkillWorkspaceStatus,
  SkillWorkspaceArtifact,
  SkillWorkspaceArtifactStatus,
  SkillWorkspaceApprovalRef,
} from '@/types/skill-workspace';

describe('SkillWorkspace types', () => {
  it('SkillWorkspace extends Timestamped', () => {
    expectTypeOf<SkillWorkspace>().toMatchTypeOf<Timestamped>();
  });

  it('SkillWorkspace.id is UUIDv7', () => {
    expectTypeOf<SkillWorkspace['id']>().toEqualTypeOf<UUIDv7>();
  });

  it('SkillWorkspace.skillId is UUIDv7', () => {
    expectTypeOf<SkillWorkspace['skillId']>().toEqualTypeOf<UUIDv7>();
  });

  it('SkillWorkspace.status is SkillWorkspaceStatus', () => {
    expectTypeOf<SkillWorkspace['status']>().toEqualTypeOf<SkillWorkspaceStatus>();
  });

  it('SkillWorkspace.description is nullable string', () => {
    expectTypeOf<SkillWorkspace['description']>().toEqualTypeOf<string | null>();
  });

  it('SkillWorkspace.currentPhase is nullable string', () => {
    expectTypeOf<SkillWorkspace['currentPhase']>().toEqualTypeOf<string | null>();
  });

  it('SkillWorkspace.currentRole is nullable string', () => {
    expectTypeOf<SkillWorkspace['currentRole']>().toEqualTypeOf<string | null>();
  });

  it('SkillWorkspaceArtifact extends Timestamped', () => {
    expectTypeOf<SkillWorkspaceArtifact>().toMatchTypeOf<Timestamped>();
  });

  it('SkillWorkspaceArtifact.workspaceId is UUIDv7', () => {
    expectTypeOf<SkillWorkspaceArtifact['workspaceId']>().toEqualTypeOf<UUIDv7>();
  });

  it('SkillWorkspaceArtifact.status is SkillWorkspaceArtifactStatus', () => {
    expectTypeOf<SkillWorkspaceArtifact['status']>().toEqualTypeOf<SkillWorkspaceArtifactStatus>();
  });

  it('SkillWorkspaceApprovalRef extends Timestamped', () => {
    expectTypeOf<SkillWorkspaceApprovalRef>().toMatchTypeOf<Timestamped>();
  });

  it('SkillWorkspaceApprovalRef.approvalId is UUIDv7', () => {
    expectTypeOf<SkillWorkspaceApprovalRef['approvalId']>().toEqualTypeOf<UUIDv7>();
  });

  it('SkillWorkspaceApprovalRef.createdAt is IsoDateString', () => {
    expectTypeOf<SkillWorkspaceApprovalRef['createdAt']>().toEqualTypeOf<IsoDateString>();
  });
});
