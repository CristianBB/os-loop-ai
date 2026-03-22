import type {
  UUIDv7,
  IsoDateString,
  AgentChangeLog,
  AgentDocument,
} from '@/types';
import type { AgentDocumentRepository, AgentChangeLogRepository } from '@/lib/db/repositories/interfaces';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';

export interface RollbackServiceDeps {
  agentDocumentRepo: AgentDocumentRepository;
  changeLogRepo: AgentChangeLogRepository;
  eventBus: RuntimeEventBus;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
}

export interface RollbackResult {
  success: boolean;
  error?: string;
  restoredVersion?: number;
  rollbackChangeLogId?: UUIDv7;
}

export async function rollbackDocument(
  deps: RollbackServiceDeps,
  documentId: UUIDv7,
): Promise<RollbackResult> {
  const { agentDocumentRepo, changeLogRepo, eventBus, idGen, tsGen } = deps;

  // Find the latest change log entry for this document
  const latestChangeLog = await changeLogRepo.getLatestByDocumentId(documentId);
  if (!latestChangeLog) {
    return { success: false, error: `No change log found for document ${documentId}` };
  }

  // Fetch the current document
  const currentDoc = await agentDocumentRepo.get(documentId);
  if (!currentDoc) {
    return { success: false, error: `Document ${documentId} not found` };
  }

  // Restore from previousSnapshot
  const previousSnapshot = latestChangeLog.previousSnapshot;
  const restoredDoc = {
    ...previousSnapshot,
    id: currentDoc.id,
    documentType: currentDoc.documentType,
    createdAt: currentDoc.createdAt,
    updatedAt: tsGen(),
  } as AgentDocument;

  await agentDocumentRepo.put(restoredDoc);

  const restoredVersion = (restoredDoc as AgentDocument & { version: number }).version;

  // Persist a rollback change log entry for audit
  const rollbackChangeLogId = idGen();
  const rollbackLog: AgentChangeLog = {
    id: rollbackChangeLogId,
    runId: null,
    documentType: currentDoc.documentType,
    documentId,
    initiatedBy: 'user',
    previousSnapshot: { ...currentDoc } as unknown as Record<string, unknown>,
    newSnapshot: { ...restoredDoc } as unknown as Record<string, unknown>,
    patch: {},
    previousVersion: currentDoc.version,
    newVersion: restoredVersion,
    createdAt: tsGen(),
  };
  await changeLogRepo.put(rollbackLog);

  // Emit event
  eventBus.emit({
    eventId: idGen(),
    runId: '' as UUIDv7,
    timestamp: tsGen(),
    type: 'document.rolledback',
    payload: {
      changeLogId: rollbackChangeLogId,
      documentType: currentDoc.documentType,
      documentId,
    },
  });

  return { success: true, restoredVersion, rollbackChangeLogId };
}
