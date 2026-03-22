import type { AgentDocument, AgentDocumentType, IsoDateString, UUIDv7 } from '@/types';
import type { AgentDocumentRepository } from '@/lib/db/repositories/interfaces';
import { DocumentNotFoundError } from '../types';

export async function getDocumentByType<T extends AgentDocument>(
  repo: AgentDocumentRepository,
  type: AgentDocumentType,
): Promise<T | null> {
  const docs = await repo.getByDocumentType(type);
  return (docs[0] as T) ?? null;
}

export async function updateDocument(
  repo: AgentDocumentRepository,
  id: UUIDv7,
  updates: Partial<AgentDocument>,
): Promise<AgentDocument> {
  const existing = await repo.get(id);
  if (!existing) {
    throw new DocumentNotFoundError(id);
  }

  const merged: AgentDocument = {
    ...existing,
    ...updates,
    // Preserve immutable fields
    id: existing.id,
    documentType: existing.documentType,
    createdAt: existing.createdAt,
    // Bump version and timestamp
    version: existing.version + 1,
    updatedAt: new Date().toISOString() as IsoDateString,
  } as AgentDocument;

  await repo.put(merged);
  return merged;
}
