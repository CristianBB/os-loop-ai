import type { UUIDv7, ApprovalRequest, ApprovalDecisionRecord, ApprovalStatus } from '@/types';
import { DexieRepository } from './base.repository';
import type { ApprovalRequestRepository, ApprovalDecisionRepository } from './interfaces';

export class DexieApprovalRequestRepository
  extends DexieRepository<ApprovalRequest>
  implements ApprovalRequestRepository
{
  async getByRunId(runId: UUIDv7): Promise<ApprovalRequest[]> {
    return this.table.where('runId').equals(runId).toArray();
  }

  async getByStatus(status: ApprovalStatus): Promise<ApprovalRequest[]> {
    return this.table.where('status').equals(status).toArray();
  }

  async getPending(): Promise<ApprovalRequest[]> {
    return this.getByStatus('pending');
  }
}

export class DexieApprovalDecisionRepository
  extends DexieRepository<ApprovalDecisionRecord>
  implements ApprovalDecisionRepository
{
  async getByRequestId(requestId: UUIDv7): Promise<ApprovalDecisionRecord[]> {
    return this.table.where('requestId').equals(requestId).toArray();
  }
}
