import type { AgentRun, AgentRunStep, RuntimeEventLogRecord, UUIDv7 } from '@/types';
import type {
  AgentRunRepository,
  AgentRunStepRepository,
  RuntimeEventLogRepository,
} from '@/lib/db/repositories/interfaces';

export interface ObservabilityServiceDeps {
  runRepo: AgentRunRepository;
  runStepRepo: AgentRunStepRepository;
  eventLogRepo: RuntimeEventLogRepository;
}

export interface RunHistoryEntry {
  run: AgentRun;
  stepCount: number;
  eventCount: number;
}

export interface RunDetail {
  run: AgentRun;
  steps: AgentRunStep[];
  eventCount: number;
}

export interface StepDetail {
  step: AgentRunStep;
  relatedEvents: RuntimeEventLogRecord[];
}

export async function getRunHistory(
  deps: ObservabilityServiceDeps,
  sessionId?: UUIDv7,
): Promise<RunHistoryEntry[]> {
  const runs = sessionId
    ? await deps.runRepo.getBySessionId(sessionId)
    : await deps.runRepo.getAll();

  const entries: RunHistoryEntry[] = await Promise.all(
    runs.map(async (run) => {
      const steps = await deps.runStepRepo.getByRunId(run.id);
      const events = await deps.eventLogRepo.getByRunId(run.id);
      return { run, stepCount: steps.length, eventCount: events.length };
    }),
  );

  entries.sort((a, b) => b.run.startedAt.localeCompare(a.run.startedAt));
  return entries;
}

export async function getRunDetail(
  deps: ObservabilityServiceDeps,
  runId: UUIDv7,
): Promise<RunDetail | null> {
  const run = await deps.runRepo.get(runId);
  if (!run) return null;

  const steps = await deps.runStepRepo.getByRunId(runId);
  steps.sort((a, b) => a.stepNumber - b.stepNumber);

  const events = await deps.eventLogRepo.getByRunId(runId);

  return { run, steps, eventCount: events.length };
}

export async function getStepDetail(
  deps: ObservabilityServiceDeps,
  runId: UUIDv7,
  stepNumber: number,
): Promise<StepDetail | null> {
  const steps = await deps.runStepRepo.getByRunId(runId);
  const step = steps.find((s) => s.stepNumber === stepNumber);
  if (!step) return null;

  const allEvents = await deps.eventLogRepo.getByRunId(runId);
  const relatedEvents = allEvents
    .filter((e) => e.timestamp >= step.startedAt && e.timestamp <= step.completedAt)
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp));

  return { step, relatedEvents };
}

export async function getRunEvents(
  deps: ObservabilityServiceDeps,
  runId: UUIDv7,
): Promise<RuntimeEventLogRecord[]> {
  const events = await deps.eventLogRepo.getByRunId(runId);
  events.sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  return events;
}
