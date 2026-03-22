import type { AgentDocument } from '@/types';
import type { AgentDocumentRepository } from '@/lib/db/repositories/interfaces';
import { seedAgent } from './bootstrap-seeder';

export async function resetAgent(
  repo: AgentDocumentRepository,
  defaultDocuments: AgentDocument[],
): Promise<void> {
  await repo.clear();
  await seedAgent(repo, defaultDocuments);
}
