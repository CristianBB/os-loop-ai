import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { uniqueDbName, ts, ts2, makeId } from './db-test-helpers';
import { AppDatabase } from '@/lib/db/database';
import {
  createSessionWithMessage,
  completeRunWithStep,
  installSkillFromMarketplace,
} from '@/lib/db/transactions';
import type {
  ConversationSession,
  ConversationMessage,
  AgentRun,
  AgentRunStep,
  SkillPackage,
  InstalledSkillRecord,
  IsoDateString,
} from '@/types';

describe('Database transactions', () => {
  let db: AppDatabase;

  beforeEach(() => {
    db = new AppDatabase(uniqueDbName());
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  describe('createSessionWithMessage', () => {
    it('atomically creates a session and initial message', async () => {
      const session: ConversationSession = {
        id: makeId(1),
        agentId: makeId(100),
        title: 'New Chat',
        titleSource: null,
        status: 'active',
        createdAt: ts,
        updatedAt: ts,
        lastMessageAt: ts,
      };

      const message: ConversationMessage = {
        id: makeId(2),
        sessionId: makeId(1),
        role: 'system',
        contentBlocks: [{ type: 'text', text: 'You are Loop.' }],
        status: 'completed',
        toolCalls: null,
        toolResults: null,
        createdAt: ts,
        updatedAt: ts,
        linkedRunId: null,
      };

      await createSessionWithMessage(db, session, message);

      const savedSession = await db.conversationSessions.get(session.id);
      const savedMessage = await db.conversationMessages.get(message.id);

      expect(savedSession).toBeDefined();
      expect(savedSession!.title).toBe('New Chat');
      expect(savedMessage).toBeDefined();
      expect(savedMessage!.sessionId).toBe(session.id);
    });
  });

  describe('completeRunWithStep', () => {
    it('atomically updates run status and adds final step', async () => {
      const run: AgentRun = {
        id: makeId(1),
        sessionId: makeId(10),
        trigger: 'user_message',
        status: 'running',
        startedAt: ts,
        completedAt: null,
        toolCallsExecuted: 0,
        error: null,
        predecessorRunId: null,
        retriedFromRunId: null,
      };

      await db.agentRuns.put(run);

      const step: AgentRunStep = {
        id: makeId(2),
        runId: makeId(1),
        stepNumber: 1,
        toolCallId: 'call-finalize-1',
        toolName: 'finalize_run',
        args: {},
        result: JSON.stringify({ summary: 'Done', totalDecisions: 1, totalDuration: 500 }),
        isError: false,
        startedAt: ts,
        completedAt: ts2,
      };

      await completeRunWithStep(db, makeId(1), step, ts2);

      const updatedRun = await db.agentRuns.get(run.id);
      expect(updatedRun!.status).toBe('completed');
      expect(updatedRun!.completedAt).toBe(ts2);
      expect(updatedRun!.toolCallsExecuted).toBe(1);

      const savedStep = await db.agentRunSteps.get(step.id);
      expect(savedStep).toBeDefined();
    });
  });

  describe('installSkillFromMarketplace', () => {
    it('atomically creates skill package and install record', async () => {
      const pkg: SkillPackage = {
        id: makeId(1),
        name: 'search',
        description: 'Web search',
        version: '1.0.0',
        sourceType: 'marketplace',
        lifecycleState: 'installed',
        sourceRepositoryUrl: null,
        author: 'dev',
        authorship: { origin: 'user' },
        manifest: {
          schemaVersion: '2.0' as const,
          capabilities: ['search'],
          requiredBindings: [],
          permissions: [],
          inputSchema: {},
          outputSchema: {},
          compatibilityRequirements: [],
          oauth: [],
          llmUsage: [],
          wasm: [],
          views: [],
          tools: [],
          lifecycleHooks: [],
          sandbox: { isolation: 'standard' as const, maxExecutionMs: 30000, maxMemoryMB: 64, allowedGlobals: [], networkRules: [] },
        },
        moduleSource: 'export async function execute(args, host) { return { result: "ok" }; }',
        compiledModule: null,
        uiModuleSource: null,
        config: null,
        configSchema: null,
        runtimeDependencies: [],
        requiredTools: [],
        docs: null,
        trustMetadata: null,
        installedAt: ts,
        forkedFrom: null,
        createdAt: ts,
        updatedAt: ts,
      };

      const record: InstalledSkillRecord = {
        skillId: makeId(1),
        sourceRepositoryId: 'repo-official',
        sourceRepositoryUrl: 'https://github.com/example/skills',
        skillSlug: 'web-search',
        installedVersion: '1.0.0',
        latestVersion: null,
        installedAt: ts,
        lastCheckedAt: ts,
      };

      await installSkillFromMarketplace(db, pkg, record);

      const savedPkg = await db.skillPackages.get(pkg.id);
      const savedRecord = await db.installedSkillRecords.get(record.skillId);

      expect(savedPkg).toBeDefined();
      expect(savedPkg!.name).toBe('search');
      expect(savedRecord).toBeDefined();
      expect(savedRecord!.sourceRepositoryId).toBe('repo-official');
    });
  });
});
