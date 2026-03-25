import type { Transaction } from 'dexie';

export const MIGRATIONS: Record<number, (tx: Transaction) => Promise<void>> = {
  3: async (tx: Transaction) => {
    const drafts = await tx.table('skillDrafts').toArray();
    for (const draft of drafts) {
      const existing = await tx.table('skillPackages').get(draft.id);
      if (existing) continue;

      await tx.table('skillPackages').put({
        id: draft.id,
        name: draft.name,
        description: draft.description,
        version: draft.version,
        sourceType: draft.sourceType,
        lifecycleState: 'draft',
        sourceRepositoryUrl: null,
        author: draft.author,
        authorship: draft.authorship,
        manifest: draft.manifest ?? {},
        moduleSource: draft.moduleSource,
        compiledModule: null,
        config: null,
        configSchema: draft.configSchema ?? null,
        runtimeDependencies: draft.runtimeDependencies ?? [],
        requiredTools: draft.requiredTools ?? [],
        docs: draft.docs ?? null,
        trustMetadata: null,
        installedAt: null,
        forkedFrom: draft.forkedFrom ?? null,
        createdAt: draft.createdAt,
        updatedAt: draft.updatedAt,
      });
    }
  },
};
