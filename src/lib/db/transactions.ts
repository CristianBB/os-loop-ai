import type {
  UUIDv7,
  IsoDateString,
  ConversationSession,
  ConversationMessage,
  AgentRunStep,
  SkillPackage,
  InstalledSkillRecord,
} from '@/types';
import type { AppDatabase } from './database';

export async function createSessionWithMessage(
  db: AppDatabase,
  session: ConversationSession,
  message: ConversationMessage,
): Promise<void> {
  await db.transaction('rw', [db.conversationSessions, db.conversationMessages], async () => {
    await db.conversationSessions.put(session);
    await db.conversationMessages.put(message);
  });
}

export async function completeRunWithStep(
  db: AppDatabase,
  runId: UUIDv7,
  step: AgentRunStep,
  completedAt: IsoDateString,
): Promise<void> {
  await db.transaction('rw', [db.agentRuns, db.agentRunSteps], async () => {
    await db.agentRunSteps.put(step);
    await db.agentRuns.where('id').equals(runId).modify({
      status: 'completed',
      completedAt,
      decisionsExecuted: step.stepNumber,
    });
  });
}

export async function installSkillFromMarketplace(
  db: AppDatabase,
  pkg: SkillPackage,
  record: InstalledSkillRecord,
): Promise<void> {
  await db.transaction('rw', [db.skillPackages, db.installedSkillRecords], async () => {
    await db.skillPackages.put(pkg);
    await db.installedSkillRecords.put(record);
  });
}
