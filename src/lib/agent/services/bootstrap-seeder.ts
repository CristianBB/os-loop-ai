import type { AgentDocument, BootstrapDefinition, IsoDateString } from '@/types';
import type { AgentDocumentRepository } from '@/lib/db/repositories/interfaces';

export async function seedAgent(
  repo: AgentDocumentRepository,
  documents: AgentDocument[],
): Promise<{ seeded: boolean }> {
  const existingCount = await repo.count();
  if (existingCount > 0) {
    return { seeded: false };
  }

  await repo.bulkPut(documents);

  // Mark bootstrap definition as completed
  const bootstrapDocs = await repo.getByDocumentType('bootstrap_definition');
  if (bootstrapDocs.length > 0) {
    const bootstrap = bootstrapDocs[0] as BootstrapDefinition;
    const completed: BootstrapDefinition = {
      ...bootstrap,
      completed: true,
      completedAt: new Date().toISOString() as IsoDateString,
    };
    await repo.put(completed);
  }

  return { seeded: true };
}
