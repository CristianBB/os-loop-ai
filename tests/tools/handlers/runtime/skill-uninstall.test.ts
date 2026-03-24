import { describe, it, expect, vi } from 'vitest';
import {
  createSkillUninstallHandler,
  SKILL_UNINSTALL_MANIFEST,
} from '@/lib/tools/handlers/runtime/skill-uninstall';
import { validateAgainstSchema } from '@/lib/tools/validate-schema';
import { validateManifest } from '@/lib/tools/validate-manifest';
import type { UUIDv7 } from '@/types';

const context = {
  runId: '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7,
  executionId: '01942e8f-8e3a-7000-8000-000000000002' as UUIDv7,
  policySet: null,
};

describe('skill_uninstall tool', () => {
  it('has a valid manifest', () => {
    const result = validateManifest(SKILL_UNINSTALL_MANIFEST);
    expect(result.valid).toBe(true);
  });

  it('requires no permissions on manifest level (policy handles approval)', () => {
    expect(SKILL_UNINSTALL_MANIFEST.permissions).toHaveLength(0);
  });

  it('calls uninstall with the correct skillId', async () => {
    const uninstallFn = vi.fn().mockResolvedValue({
      skillId: 'skill-123',
      name: 'Web Search',
      status: 'disabled',
    });
    const handler = createSkillUninstallHandler({ uninstall: uninstallFn });

    await handler.execute({ skillId: 'skill-123' }, context);

    expect(uninstallFn).toHaveBeenCalledWith('skill-123');
  });

  it('returns uninstall result', async () => {
    const handler = createSkillUninstallHandler({
      uninstall: async (skillId) => ({
        skillId,
        name: 'Code Review',
        status: 'disabled',
      }),
    });

    const result = (await handler.execute({ skillId: 'skill-456' }, context)) as {
      skillId: string;
      name: string;
      status: string;
    };

    expect(result.skillId).toBe('skill-456');
    expect(result.name).toBe('Code Review');
    expect(result.status).toBe('disabled');
  });

  it('propagates errors from uninstall', async () => {
    const handler = createSkillUninstallHandler({
      uninstall: async () => {
        throw new Error('Skill not found: nonexistent');
      },
    });

    await expect(handler.execute({ skillId: 'nonexistent' }, context)).rejects.toThrow(
      'Skill not found: nonexistent',
    );
  });

  it('output validates against outputSchema', async () => {
    const handler = createSkillUninstallHandler({
      uninstall: async () => ({
        skillId: 'skill-1',
        name: 'Test Skill',
        status: 'disabled',
      }),
    });
    const result = await handler.execute({ skillId: 'skill-1' }, context);
    const validation = validateAgainstSchema(result, SKILL_UNINSTALL_MANIFEST.outputSchema);
    expect(validation.valid).toBe(true);
  });
});
