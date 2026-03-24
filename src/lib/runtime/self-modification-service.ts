import type {
  UUIDv7,
  IsoDateString,
  AgentChangeLog,
  AgentDocument,
  AgentDocumentType,
} from '@/types';
import type { AgentDocumentRepository, AgentChangeLogRepository } from '@/lib/db/repositories/interfaces';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import { validateDocumentPatch } from './document-patch-validator';

export interface SelfModificationServiceDeps {
  agentDocumentRepo: AgentDocumentRepository;
  changeLogRepo: AgentChangeLogRepository;
  eventBus: RuntimeEventBus;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
}

export interface SelfModificationResult {
  success: boolean;
  error?: string;
  newVersion?: number;
  changeLogId?: UUIDv7;
}

export interface SelfModifyDocumentInput {
  documentType: AgentDocumentType;
  patch: Record<string, unknown>;
}

export async function applySelfModification(
  deps: SelfModificationServiceDeps,
  input: SelfModifyDocumentInput,
  runId: UUIDv7,
): Promise<SelfModificationResult> {
  const { agentDocumentRepo, changeLogRepo, eventBus, idGen, tsGen } = deps;

  // Validate the patch
  const validation = validateDocumentPatch(input.documentType, input.patch, 'agent');
  if (!validation.valid) {
    return { success: false, error: validation.reason };
  }

  // Find the existing document
  const docs = await agentDocumentRepo.getByDocumentType(input.documentType);
  const existing = docs[0];
  if (!existing) {
    return { success: false, error: `Document of type ${input.documentType} not found` };
  }

  // Snapshot the previous state
  const previousSnapshot = { ...existing } as unknown as Record<string, unknown>;
  const previousVersion = existing.version;

  // Apply the patch
  const merged: AgentDocument = {
    ...existing,
    ...input.patch,
    // Preserve immutable fields
    id: existing.id,
    documentType: existing.documentType,
    createdAt: existing.createdAt,
    // Bump version and timestamp
    version: existing.version + 1,
    updatedAt: tsGen(),
  } as AgentDocument;

  await agentDocumentRepo.put(merged);

  const newSnapshot = { ...merged } as unknown as Record<string, unknown>;
  const newVersion = merged.version;

  // Persist change log
  const changeLogId = idGen();
  const changeLog: AgentChangeLog = {
    id: changeLogId,
    runId,
    documentType: input.documentType,
    documentId: existing.id,
    initiatedBy: 'agent',
    previousSnapshot,
    newSnapshot,
    patch: input.patch,
    previousVersion,
    newVersion,
    createdAt: tsGen(),
  };
  await changeLogRepo.put(changeLog);

  // Emit event
  eventBus.emit({
    eventId: idGen(),
    runId,
    timestamp: tsGen(),
    type: 'document.changed',
    payload: {
      changeLogId,
      documentType: input.documentType,
      documentId: existing.id,
      initiatedBy: 'agent',
    },
  });

  return { success: true, newVersion, changeLogId };
}
