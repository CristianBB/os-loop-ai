/**
 * Sentinel errors thrown by host.run methods to signal control flow changes.
 * These are caught by the flow/agentic engines and translated into execution results.
 * They are NOT real errors — they are cooperative signals from the skill module.
 */

export class SkillPausedSignal extends Error {
  readonly __signal = 'paused' as const;
  constructor(public readonly reason: string) {
    super(`Skill paused: ${reason}`);
    this.name = 'SkillPausedSignal';
  }
}

export class SkillWaitingInputSignal extends Error {
  readonly __signal = 'waiting_input' as const;
  constructor(public readonly requestId: string) {
    super(`Skill waiting for user input: ${requestId}`);
    this.name = 'SkillWaitingInputSignal';
  }
}

export class SkillBudgetExceededSignal extends Error {
  readonly __signal = 'budget_exceeded' as const;
  constructor(
    public readonly stepCount: number,
    public readonly maxSteps: number,
  ) {
    super(`Skill step budget exceeded: ${stepCount}/${maxSteps}`);
    this.name = 'SkillBudgetExceededSignal';
  }
}

export class SkillWaitingBridgeJobSignal extends Error {
  readonly __signal = 'waiting_bridge_job' as const;
  constructor(public readonly bridgeRunId: string) {
    super(`Skill waiting for bridge job: ${bridgeRunId}`);
    this.name = 'SkillWaitingBridgeJobSignal';
  }
}

export function isSkillSignal(err: unknown): err is SkillPausedSignal | SkillWaitingInputSignal | SkillBudgetExceededSignal | SkillWaitingBridgeJobSignal {
  return (
    err instanceof SkillPausedSignal ||
    err instanceof SkillWaitingInputSignal ||
    err instanceof SkillBudgetExceededSignal ||
    err instanceof SkillWaitingBridgeJobSignal
  );
}
