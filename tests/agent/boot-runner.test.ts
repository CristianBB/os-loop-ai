import { describe, it, expect } from 'vitest';
import { runBoot } from '@/lib/agent/services/boot-runner';
import type { BootStep, BootContext } from '@/lib/agent/types';
import type { AgentDocumentRepository } from '@/lib/db/repositories/interfaces';

const stubContext: BootContext = {
  agentDocumentRepo: {} as AgentDocumentRepository,
};

function makeStep(name: string, order: number, fn?: (ctx: BootContext) => Promise<void>): BootStep {
  return {
    name,
    order,
    execute: fn ?? (async () => {}),
  };
}

describe('runBoot', () => {
  it('returns completed when all steps succeed', async () => {
    const steps = [makeStep('a', 1), makeStep('b', 2), makeStep('c', 3)];
    const result = await runBoot(steps, stubContext);

    expect(result.status).toBe('completed');
    expect(result.steps).toHaveLength(3);
    for (const s of result.steps) {
      expect(s.status).toBe('completed');
    }
  });

  it('returns partial when one step fails', async () => {
    const steps = [
      makeStep('a', 1),
      makeStep('b', 2, async () => {
        throw new Error('step b failed');
      }),
      makeStep('c', 3),
    ];
    const result = await runBoot(steps, stubContext);

    expect(result.status).toBe('partial');
    expect(result.steps[0].status).toBe('completed');
    expect(result.steps[1].status).toBe('failed');
    expect(result.steps[1].error).toBe('step b failed');
    expect(result.steps[2].status).toBe('completed');
  });

  it('returns failed when all steps fail', async () => {
    const fail = async () => {
      throw new Error('fail');
    };
    const steps = [makeStep('a', 1, fail), makeStep('b', 2, fail)];
    const result = await runBoot(steps, stubContext);

    expect(result.status).toBe('failed');
  });

  it('executes steps in order regardless of array order', async () => {
    const order: string[] = [];
    const steps = [
      makeStep('c', 3, async () => { order.push('c'); }),
      makeStep('a', 1, async () => { order.push('a'); }),
      makeStep('b', 2, async () => { order.push('b'); }),
    ];
    await runBoot(steps, stubContext);

    expect(order).toEqual(['a', 'b', 'c']);
  });

  it('each step result has durationMs >= 0', async () => {
    const steps = [makeStep('a', 1)];
    const result = await runBoot(steps, stubContext);

    expect(result.steps[0].durationMs).toBeGreaterThanOrEqual(0);
  });

  it('has totalDurationMs >= 0', async () => {
    const steps = [makeStep('a', 1), makeStep('b', 2)];
    const result = await runBoot(steps, stubContext);

    expect(result.totalDurationMs).toBeGreaterThanOrEqual(0);
  });

  it('returns completed with empty steps array for no steps', async () => {
    const result = await runBoot([], stubContext);

    expect(result.status).toBe('completed');
    expect(result.steps).toHaveLength(0);
  });

  it('continues executing remaining steps after a failure', async () => {
    const executed: string[] = [];
    const steps = [
      makeStep('a', 1, async () => {
        executed.push('a');
        throw new Error('fail');
      }),
      makeStep('b', 2, async () => { executed.push('b'); }),
    ];
    await runBoot(steps, stubContext);

    expect(executed).toEqual(['a', 'b']);
  });
});
