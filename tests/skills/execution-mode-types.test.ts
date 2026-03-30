import { describe, it, expect } from 'vitest';
import type {
  WorkspaceRun,
  SkillExecutionDefinition,
  SkillHostCapabilities,
  SkillHostRun,
  SkillModuleExecutionResult,
  SkillExecutionMode,
  SkillAgenticConfig,
  UUIDv7,
  IsoDateString,
} from '@/types';

describe('execution mode type extensions', () => {
  const id = '0191a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b' as UUIDv7;
  const ts = '2026-03-29T00:00:00.000Z' as IsoDateString;

  describe('WorkspaceRun', () => {
    it('accepts executionMode, stepCount, stepBudget as optional fields', () => {
      const run: WorkspaceRun = {
        id,
        workspaceId: id,
        skillId: id,
        status: 'running',
        startedAt: ts,
        completedAt: null,
        currentPhase: null,
        currentRole: null,
        currentStep: null,
        progress: { percent: null, message: null },
        waitingFor: { kind: 'none', refId: null, prompt: null },
        recovery: { checkpointId: null, recoverable: false, dirty: false, reviewRequired: false, lastRecoveryError: null },
        createdAt: ts,
        updatedAt: ts,
        executionMode: 'agentic',
        stepCount: 5,
        stepBudget: 20,
      };
      expect(run.executionMode).toBe('agentic');
      expect(run.stepCount).toBe(5);
      expect(run.stepBudget).toBe(20);
    });

    it('remains backward-compatible without new fields', () => {
      const run: WorkspaceRun = {
        id,
        workspaceId: id,
        skillId: id,
        status: 'queued',
        startedAt: ts,
        completedAt: null,
        currentPhase: null,
        currentRole: null,
        currentStep: null,
        progress: { percent: null, message: null },
        waitingFor: { kind: 'none', refId: null, prompt: null },
        recovery: { checkpointId: null, recoverable: false, dirty: false, reviewRequired: false, lastRecoveryError: null },
        createdAt: ts,
        updatedAt: ts,
      };
      expect(run.executionMode).toBeUndefined();
      expect(run.stepCount).toBeUndefined();
      expect(run.stepBudget).toBeUndefined();
    });
  });

  describe('SkillExecutionDefinition', () => {
    it('accepts executionMode and agenticConfig as optional fields', () => {
      const agenticConfig: SkillAgenticConfig = {
        enabled: true,
        requiresWorkspace: true,
        supportsBackgroundExecution: false,
        supportsRoleBasedExecution: true,
        maxStepsPerRun: 100,
        defaultStepBudget: 50,
      };
      const def: SkillExecutionDefinition = {
        skillId: id,
        executionId: id,
        runId: id,
        args: {},
        timeout: 30000,
        executionMode: 'agentic',
        agenticConfig,
      };
      expect(def.executionMode).toBe('agentic');
      expect(def.agenticConfig?.maxStepsPerRun).toBe(100);
    });

    it('remains backward-compatible without new fields', () => {
      const def: SkillExecutionDefinition = {
        skillId: id,
        executionId: id,
        runId: id,
        args: {},
        timeout: 30000,
      };
      expect(def.executionMode).toBeUndefined();
      expect(def.agenticConfig).toBeUndefined();
    });
  });

  describe('SkillHostRun', () => {
    it('interface is assignable with all required methods', () => {
      const hostRun: SkillHostRun = {
        pause: async () => {},
        requestInput: async () => ({}),
        checkpoint: async () => {},
        reportStep: () => {},
        getStepCount: () => 0,
        getStepBudget: () => null,
      };
      expect(hostRun.getStepCount()).toBe(0);
      expect(hostRun.getStepBudget()).toBeNull();
    });
  });

  describe('SkillHostCapabilities', () => {
    it('accepts optional run property', () => {
      // Type-level check: run is optional on SkillHostCapabilities
      const capabilities = { run: undefined } as Partial<SkillHostCapabilities>;
      expect(capabilities.run).toBeUndefined();
    });
  });

  describe('SkillModuleExecutionResult', () => {
    it('accepts new status values: paused, waiting_input, budget_exceeded', () => {
      const statuses: SkillModuleExecutionResult['status'][] = [
        'completed',
        'failed',
        'timeout',
        'paused',
        'waiting_input',
        'budget_exceeded',
      ];
      expect(statuses).toHaveLength(6);
    });
  });

  describe('SkillExecutionMode', () => {
    it('union includes declarative, flow, agentic', () => {
      const modes: SkillExecutionMode[] = ['declarative', 'flow', 'agentic'];
      expect(modes).toHaveLength(3);
    });
  });
});
