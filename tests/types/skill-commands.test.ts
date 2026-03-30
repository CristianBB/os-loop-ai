import { describe, it, expectTypeOf } from 'vitest';
import type {
  SkillMutationCommand,
  CreateSkillDefinitionCommand,
  CreateSkillVersionCommand,
  CreateSkillInstanceCommand,
  UpdateSkillInstanceConfigurationCommand,
  SwitchSkillInstanceVersionCommand,
  VersionMigrationPlan,
} from '@/types/skill-commands';

describe('SkillMutationCommand discriminated union', () => {
  it('narrows to CreateSkillDefinitionCommand on kind', () => {
    const cmd = { kind: 'CREATE_DEFINITION' as const, workspaceId: 'ws', slug: 's', displayName: 'd', description: 'desc', sourceType: 'generated' as const };
    expectTypeOf(cmd).toMatchTypeOf<CreateSkillDefinitionCommand>();
  });

  it('narrows to CreateSkillVersionCommand on kind', () => {
    const cmd = { kind: 'CREATE_VERSION' as const, workspaceId: 'ws', version: '1.0.0', manifest: {} as any, moduleSource: '', createdBy: 'agent' as const };
    expectTypeOf(cmd).toMatchTypeOf<CreateSkillVersionCommand>();
  });

  it('narrows to CreateSkillInstanceCommand on kind', () => {
    const cmd = { kind: 'CREATE_INSTANCE' as const, workspaceId: 'ws', instanceKey: 'k', displayName: 'd' };
    expectTypeOf(cmd).toMatchTypeOf<CreateSkillInstanceCommand>();
  });

  it('narrows to UpdateSkillInstanceConfigurationCommand on kind', () => {
    const cmd = { kind: 'UPDATE_INSTANCE_CONFIGURATION' as const, workspaceId: 'ws', skillInstanceId: 'i' as any };
    expectTypeOf(cmd).toMatchTypeOf<UpdateSkillInstanceConfigurationCommand>();
  });

  it('narrows to SwitchSkillInstanceVersionCommand on kind', () => {
    const cmd = { kind: 'SWITCH_INSTANCE_VERSION' as const, workspaceId: 'ws', skillInstanceId: 'i' as any, targetVersionId: 'v' as any, autoMigrateCompatibleBindings: true };
    expectTypeOf(cmd).toMatchTypeOf<SwitchSkillInstanceVersionCommand>();
  });

  it('union type accepts all command kinds', () => {
    expectTypeOf<CreateSkillDefinitionCommand>().toMatchTypeOf<SkillMutationCommand>();
    expectTypeOf<CreateSkillVersionCommand>().toMatchTypeOf<SkillMutationCommand>();
    expectTypeOf<CreateSkillInstanceCommand>().toMatchTypeOf<SkillMutationCommand>();
    expectTypeOf<UpdateSkillInstanceConfigurationCommand>().toMatchTypeOf<SkillMutationCommand>();
    expectTypeOf<SwitchSkillInstanceVersionCommand>().toMatchTypeOf<SkillMutationCommand>();
  });

  it('VersionMigrationPlan has optional fields', () => {
    const plan: VersionMigrationPlan = {};
    expectTypeOf(plan).toMatchTypeOf<VersionMigrationPlan>();
  });
});
