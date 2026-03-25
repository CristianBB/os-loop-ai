import { describe, it, expect, vi } from 'vitest';
import { createSkillGenerateLocalHandler } from '@/lib/tools/handlers/runtime/skill-generate-local';
import type { SkillGenerateLocalDeps } from '@/lib/tools/handlers/runtime/skill-generate-local';
import type { UUIDv7 } from '@/types';

const CONTEXT = {
  runId: '01942e8f-0000-7000-8000-000000000001' as UUIDv7,
  executionId: '01942e8f-0000-7000-8000-000000000002' as UUIDv7,
  policySet: null,
};

function makeDeps(): SkillGenerateLocalDeps & { generate: ReturnType<typeof vi.fn> } {
  return {
    generate: vi.fn().mockResolvedValue({ status: 'success', skillId: 's1', skillName: 'test' }),
  };
}

describe('skill_generate_local handler', () => {
  it('passes array constraints directly', async () => {
    const deps = makeDeps();
    const handler = createSkillGenerateLocalHandler(deps);

    await handler.execute(
      { description: 'Read emails', constraints: ['Use OAuth2', 'Handle rate limits'] },
      CONTEXT,
    );

    expect(deps.generate).toHaveBeenCalledWith('Read emails', ['Use OAuth2', 'Handle rate limits']);
  });

  it('coerces string constraints into an array', async () => {
    const deps = makeDeps();
    const handler = createSkillGenerateLocalHandler(deps);

    await handler.execute(
      { description: 'Read emails', constraints: '- Use OAuth2\n- Handle rate limits\n- Validate inputs' },
      CONTEXT,
    );

    expect(deps.generate).toHaveBeenCalledWith('Read emails', [
      'Use OAuth2',
      'Handle rate limits',
      'Validate inputs',
    ]);
  });

  it('handles missing constraints gracefully', async () => {
    const deps = makeDeps();
    const handler = createSkillGenerateLocalHandler(deps);

    await handler.execute({ description: 'Read emails' }, CONTEXT);

    expect(deps.generate).toHaveBeenCalledWith('Read emails', []);
  });

  it('strips bullet markers from string constraints', async () => {
    const deps = makeDeps();
    const handler = createSkillGenerateLocalHandler(deps);

    await handler.execute(
      { description: 'Test', constraints: '* First\n• Second\n- Third' },
      CONTEXT,
    );

    expect(deps.generate).toHaveBeenCalledWith('Test', ['First', 'Second', 'Third']);
  });
});
