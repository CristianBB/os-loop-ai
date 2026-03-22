import type { UUIDv7, IsoDateString, AgentRun, RunStatus, AgentRunStep, RuntimeEventLogRecord } from '@/types';
import { DexieRepository } from './base.repository';
import type { AgentRunRepository, AgentRunStepRepository, RuntimeEventLogRepository } from './interfaces';

export class DexieAgentRunRepository
  extends DexieRepository<AgentRun>
  implements AgentRunRepository
{
  async getBySessionId(sessionId: UUIDv7): Promise<AgentRun[]> {
    return this.table.where('sessionId').equals(sessionId).toArray();
  }

  async getByStatus(status: RunStatus): Promise<AgentRun[]> {
    return this.table.where('status').equals(status).toArray();
  }
}

export class DexieAgentRunStepRepository
  extends DexieRepository<AgentRunStep>
  implements AgentRunStepRepository
{
  async getByRunId(runId: UUIDv7): Promise<AgentRunStep[]> {
    return this.table.where('runId').equals(runId).toArray();
  }
}

export class DexieRuntimeEventLogRepository
  extends DexieRepository<RuntimeEventLogRecord>
  implements RuntimeEventLogRepository
{
  async getByRunId(runId: UUIDv7): Promise<RuntimeEventLogRecord[]> {
    return this.table.where('runId').equals(runId).toArray();
  }

  async getByType(type: string): Promise<RuntimeEventLogRecord[]> {
    return this.table.where('type').equals(type).toArray();
  }

  async getByTimeRange(from: IsoDateString, to: IsoDateString): Promise<RuntimeEventLogRecord[]> {
    return this.table.where('timestamp').between(from, to, true, true).toArray();
  }
}
