import { describe, it, expect } from 'vitest';
import type { UUIDv7, WakeLockPreference } from '@/types';
import type { WakeLockManager } from '@/lib/capabilities/wake-lock/wake-lock-manager';
import type { ScheduledTaskRepository } from '@/lib/db/repositories/interfaces';
import {
  createRuntimeAssessLongRunningRiskHandler,
  type RuntimeAssessLongRunningRiskDeps,
} from '@/lib/tools/handlers/runtime/runtime-assess-long-running-risk';

function makeStubWakeLockManager(
  active = false,
  runId: UUIDv7 | null = null,
  available = true,
): WakeLockManager {
  return {
    async acquire() { return available; },
    async release() {},
    isActive() { return active; },
    activeRunId() { return runId; },
    dispose() {},
  };
}

function makeStubTaskRepo(): ScheduledTaskRepository {
  return {
    async get() { return undefined; },
    async getAll() { return []; },
    async put() { return ''; },
    async bulkPut() { return []; },
    async delete() {},
    async count() { return 0; },
    async clear() {},
    async getEnabled() { return []; },
    async getDueBy() { return []; },
  };
}

function makeDeps(overrides: Partial<RuntimeAssessLongRunningRiskDeps> = {}): RuntimeAssessLongRunningRiskDeps {
  return {
    wakeLockManager: makeStubWakeLockManager(),
    getWakeLockPreference: () => 'ask_every_time' as WakeLockPreference,
    wakeLockAvailable: true,
    ...overrides,
  };
}

const context = { runId: 'run-1' as UUIDv7, executionId: 'exec-1' as UUIDv7, policySet: null };

describe('runtime_assess_long_running_risk', () => {
  it('returns critical risk for long duration with critical sensitivity', async () => {
    const handler = createRuntimeAssessLongRunningRiskHandler(makeDeps());
    const result = await handler.execute(
      { expectedDurationMinutes: 10, taskType: 'data_processing', interruptionSensitivity: 'critical' },
      context,
    ) as Record<string, unknown>;

    expect(result.riskLevel).toBe('critical');
    expect(result.wakeLockRecommendation).toBe('acquire');
  });

  it('returns low risk for short duration with low sensitivity', async () => {
    const handler = createRuntimeAssessLongRunningRiskHandler(makeDeps());
    const result = await handler.execute(
      { expectedDurationMinutes: 0.5, taskType: 'other', interruptionSensitivity: 'low' },
      context,
    ) as Record<string, unknown>;

    expect(result.riskLevel).toBe('low');
    expect(result.wakeLockRecommendation).toBe('skip');
  });

  it('returns medium risk for moderate duration with medium sensitivity', async () => {
    const handler = createRuntimeAssessLongRunningRiskHandler(makeDeps());
    const result = await handler.execute(
      { expectedDurationMinutes: 3, taskType: 'api_calls', interruptionSensitivity: 'medium' },
      context,
    ) as Record<string, unknown>;

    expect(result.riskLevel).toBe('medium');
  });

  it('returns high risk for long duration with high sensitivity', async () => {
    const handler = createRuntimeAssessLongRunningRiskHandler(makeDeps());
    const result = await handler.execute(
      { expectedDurationMinutes: 6, taskType: 'file_operations', interruptionSensitivity: 'high' },
      context,
    ) as Record<string, unknown>;

    expect(result.riskLevel).toBe('critical');
    expect(result.wakeLockRecommendation).toBe('acquire');
  });

  it('recommends skip when preference is never', async () => {
    const handler = createRuntimeAssessLongRunningRiskHandler(makeDeps({
      getWakeLockPreference: () => 'never' as WakeLockPreference,
    }));
    const result = await handler.execute(
      { expectedDurationMinutes: 10, taskType: 'data_processing', interruptionSensitivity: 'critical' },
      context,
    ) as Record<string, unknown>;

    expect(result.wakeLockRecommendation).toBe('skip');
    expect(result.reasoning).toContain('never');
  });

  it('recommends acquire when preference is allow_agent', async () => {
    const handler = createRuntimeAssessLongRunningRiskHandler(makeDeps({
      getWakeLockPreference: () => 'allow_agent' as WakeLockPreference,
    }));
    const result = await handler.execute(
      { expectedDurationMinutes: 3, taskType: 'api_calls', interruptionSensitivity: 'medium' },
      context,
    ) as Record<string, unknown>;

    expect(result.wakeLockRecommendation).toBe('acquire');
  });

  it('recommends skip when wake lock is unavailable', async () => {
    const handler = createRuntimeAssessLongRunningRiskHandler(makeDeps({
      wakeLockAvailable: false,
      getWakeLockPreference: () => 'allow_agent' as WakeLockPreference,
    }));
    const result = await handler.execute(
      { expectedDurationMinutes: 10, taskType: 'data_processing', interruptionSensitivity: 'critical' },
      context,
    ) as Record<string, unknown>;

    expect(result.wakeLockRecommendation).toBe('skip');
    expect(result.wakeLockAvailable).toBe(false);
  });

  it('reports current wake lock status', async () => {
    const handler = createRuntimeAssessLongRunningRiskHandler(makeDeps({
      wakeLockManager: makeStubWakeLockManager(true, 'run-active' as UUIDv7),
    }));
    const result = await handler.execute(
      { expectedDurationMinutes: 1, taskType: 'other', interruptionSensitivity: 'low' },
      context,
    ) as Record<string, unknown>;

    expect(result.wakeLockCurrentlyActive).toBe(true);
  });

  it('includes scheduler suggestion for very long tasks', async () => {
    const handler = createRuntimeAssessLongRunningRiskHandler(makeDeps());
    const result = await handler.execute(
      { expectedDurationMinutes: 45, taskType: 'data_processing', interruptionSensitivity: 'high' },
      context,
    ) as Record<string, unknown>;

    const mitigations = result.mitigations as string[];
    expect(mitigations.some(m => m.toLowerCase().includes('scheduler'))).toBe(true);
  });

  it('includes resumability note', async () => {
    const handler = createRuntimeAssessLongRunningRiskHandler(makeDeps());
    const result = await handler.execute(
      { expectedDurationMinutes: 5, taskType: 'api_calls', interruptionSensitivity: 'medium' },
      context,
    ) as Record<string, unknown>;

    expect(typeof result.resumabilityNote).toBe('string');
    expect((result.resumabilityNote as string).length).toBeGreaterThan(0);
  });

  it('has correct manifest name and schema', () => {
    const handler = createRuntimeAssessLongRunningRiskHandler(makeDeps());
    expect(handler.manifest.name).toBe('runtime_assess_long_running_risk');
    expect(handler.manifest.inputSchema.required).toContain('expectedDurationMinutes');
    expect(handler.manifest.inputSchema.required).toContain('taskType');
    expect(handler.manifest.inputSchema.required).toContain('interruptionSensitivity');
  });
});
