import type { Transaction } from 'dexie';

export const MIGRATIONS: Record<number, (tx: Transaction) => Promise<void>> = {
  3: async (tx: Transaction) => {
    await tx
      .table('memoryEntries')
      .toCollection()
      .modify((entry) => {
        if (!('agentId' in entry)) {
          entry.agentId = '00000000-0000-7000-8000-000000000000';
        }
        if (!('title' in entry)) {
          entry.title = null;
        }
        if (!('sourceRefs' in entry)) {
          entry.sourceRefs = [];
        }
      });
  },
  4: async (tx: Transaction) => {
    await tx
      .table('skillDrafts')
      .toCollection()
      .modify((draft) => {
        if (!('version' in draft)) {
          draft.version = '0.1.0';
        }
        if (!('sourceType' in draft)) {
          draft.sourceType = 'local';
        }
        if (!('author' in draft)) {
          draft.author = 'unknown';
        }
        if (!('authorship' in draft)) {
          draft.authorship = { origin: 'user' };
        }
        if (!('updatedAt' in draft)) {
          draft.updatedAt = draft.createdAt;
        }
        if (!('configSchema' in draft)) {
          draft.configSchema = null;
        }
        if (!('runtimeDependencies' in draft)) {
          draft.runtimeDependencies = [];
        }
        if (!('requiredTools' in draft)) {
          draft.requiredTools = [];
        }
        if (!('docs' in draft)) {
          draft.docs = null;
        }
      });

    await tx
      .table('skillPackages')
      .toCollection()
      .modify((pkg) => {
        if (!('authorship' in pkg)) {
          pkg.authorship = { origin: 'user' };
        }
        if (!('configSchema' in pkg)) {
          pkg.configSchema = null;
        }
        if (!('runtimeDependencies' in pkg)) {
          pkg.runtimeDependencies = [];
        }
        if (!('requiredTools' in pkg)) {
          pkg.requiredTools = [];
        }
        if (!('docs' in pkg)) {
          pkg.docs = null;
        }
      });
  },
  2: async (tx: Transaction) => {
    await tx
      .table('conversationSessions')
      .toCollection()
      .modify((session) => {
        if (!('agentId' in session)) {
          session.agentId = '00000000-0000-7000-8000-000000000000';
        }
        delete session.messageCount;
        if (session.titleSource === 'auto') {
          session.titleSource = 'generated';
        } else if (session.titleSource === 'user') {
          session.titleSource = 'manual';
        }
      });

    await tx
      .table('conversationMessages')
      .toCollection()
      .modify((msg) => {
        if (!('updatedAt' in msg)) {
          msg.updatedAt = msg.completedAt ?? msg.createdAt;
        }
        if (!('linkedRunId' in msg)) {
          msg.linkedRunId = null;
        }
        if (!('status' in msg) || msg.status === undefined) {
          msg.status = 'completed';
        }
        delete msg.content;
        delete msg.metadata;
        delete msg.completedAt;
      });

    await tx
      .table('checkpointSummaries')
      .toCollection()
      .modify((cp) => {
        if (cp.summary && typeof cp.summary === 'object') {
          const s = cp.summary;
          cp.goals = s.goals ?? [];
          cp.unresolvedItems = s.unresolvedTasks ?? [];
          cp.learnedPreferences = s.preferences ?? [];
          cp.referencedTools = s.referencedTools ?? [];
          cp.referencedSkills = s.referencedSkills ?? [];
          cp.extractedMemoryCandidates = s.memoryCandidates ?? [];
          cp.summary = s.narrative ?? '';
        }
        cp.turnRangeStart = cp.turnRangeStart ?? 0;
        cp.turnRangeEnd = cp.turnRangeEnd ?? 0;
        delete cp.compactionJobId;
        delete cp.fromMessageId;
        delete cp.toMessageId;
      });
  },
  9: async (tx: Transaction) => {
    const OFFICIAL_REPO_URL = 'https://github.com/os-loop-ai/marketplace';
    const existingSource = await tx.table('repositorySources').get(OFFICIAL_REPO_URL);
    if (!existingSource) {
      await tx.table('repositorySources').add({
        url: OFFICIAL_REPO_URL,
        name: 'Official OS Loop AI',
        enabled: true,
        official: true,
        addedAt: new Date().toISOString(),
      });
    }

    await tx
      .table('installedSkillRecords')
      .toCollection()
      .modify((record) => {
        if (!('sourceRepositoryUrl' in record)) {
          record.sourceRepositoryUrl = undefined;
        }
      });

    await tx
      .table('skillPackages')
      .toCollection()
      .modify((pkg) => {
        if (!('sourceRepositoryUrl' in pkg)) {
          pkg.sourceRepositoryUrl = null;
        }
      });
  },
  10: async (tx: Transaction) => {
    const OFFICIAL_REPO_URL = 'https://github.com/os-loop-ai/marketplace';
    const now = new Date().toISOString();

    // Migrate repositorySources: url→remoteUrl, name→label, official→isOfficial, addedAt→createdAt
    const oldSources = await tx.table('repositorySources').toArray();
    await tx.table('repositorySources').clear();
    for (const old of oldSources) {
      await tx.table('repositorySources').add({
        id: old.official ? 'official' : `custom-${old.url.replace(/[^a-zA-Z0-9]/g, '-')}`,
        label: old.name,
        kind: old.official ? 'official' : 'custom',
        remoteUrl: old.url,
        enabled: old.enabled,
        priority: old.official ? 0 : 100,
        trustMode: old.official ? 'full' : 'manual_review',
        isOfficial: old.official,
        createdAt: old.addedAt ?? now,
        updatedAt: now,
      });
    }

    // Ensure official source exists
    const officialExists = await tx.table('repositorySources').get('official');
    if (!officialExists) {
      await tx.table('repositorySources').add({
        id: 'official',
        label: 'Official OS Loop AI',
        kind: 'official',
        remoteUrl: OFFICIAL_REPO_URL,
        enabled: true,
        priority: 0,
        trustMode: 'full',
        isOfficial: true,
        createdAt: now,
        updatedAt: now,
      });
    }

    // Migrate installedSkillRecords: marketplaceId → sourceRepositoryId + skillSlug
    await tx
      .table('installedSkillRecords')
      .toCollection()
      .modify((record) => {
        const repoUrl = record.sourceRepositoryUrl ?? OFFICIAL_REPO_URL;
        const marketplaceId = record.marketplaceId ?? '';
        const slug = marketplaceId.includes('/')
          ? marketplaceId.split('/').pop() ?? marketplaceId
          : marketplaceId;

        // Find source ID
        const isOfficial = repoUrl === OFFICIAL_REPO_URL;
        record.sourceRepositoryId = isOfficial ? 'official' : `custom-${repoUrl.replace(/[^a-zA-Z0-9]/g, '-')}`;
        record.sourceRepositoryUrl = repoUrl;
        record.skillSlug = slug;
        delete record.marketplaceId;
      });

    // Clean TrustMetadata on skillPackages
    await tx
      .table('skillPackages')
      .toCollection()
      .modify((pkg) => {
        if (pkg.trustMetadata) {
          delete pkg.trustMetadata.installCount;
          delete pkg.trustMetadata.rating;
          delete pkg.trustMetadata.ratingCount;
          if (pkg.trustMetadata.official !== undefined) {
            pkg.trustMetadata.isOfficial = pkg.trustMetadata.official;
            delete pkg.trustMetadata.official;
          }
          if (pkg.trustMetadata.isOfficial === undefined) {
            pkg.trustMetadata.isOfficial = false;
          }
          if (pkg.trustMetadata.repositoryStars === undefined) {
            pkg.trustMetadata.repositoryStars = null;
          }
          if (pkg.trustMetadata.lastCommitAt === undefined) {
            pkg.trustMetadata.lastCommitAt = null;
          }
        }
        delete pkg.marketplaceId;
      });
  },
  11: async (tx: Transaction) => {
    // Backfill forkedFrom: null on existing skill drafts
    await tx
      .table('skillDrafts')
      .toCollection()
      .modify((draft) => {
        if (!('forkedFrom' in draft)) {
          draft.forkedFrom = null;
        }
      });
  },
};
