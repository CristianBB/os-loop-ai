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
};
