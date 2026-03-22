import { describe, it, expectTypeOf } from 'vitest';
import type {
  Repository,
  AgentDocumentRepository,
  ConversationMessageRepository,
  MemoryEntryRepository,
  CredentialBindingRepository,
  ScheduledTaskRepository,
  RuntimeEventLogRepository,
} from '@/lib/db/repositories/interfaces';
import type { AgentDocument, ConversationMessage, MemoryEntry, CredentialBinding, ScheduledTask, RuntimeEventLogRecord } from '@/types';

describe('Repository interfaces — compile-time checks', () => {
  it('Repository<T> has the correct shape', () => {
    expectTypeOf<Repository<{ id: string }>>().toHaveProperty('get');
    expectTypeOf<Repository<{ id: string }>>().toHaveProperty('getAll');
    expectTypeOf<Repository<{ id: string }>>().toHaveProperty('put');
    expectTypeOf<Repository<{ id: string }>>().toHaveProperty('bulkPut');
    expectTypeOf<Repository<{ id: string }>>().toHaveProperty('delete');
    expectTypeOf<Repository<{ id: string }>>().toHaveProperty('count');
    expectTypeOf<Repository<{ id: string }>>().toHaveProperty('clear');
  });

  it('AgentDocumentRepository extends Repository<AgentDocument>', () => {
    expectTypeOf<AgentDocumentRepository>().toMatchTypeOf<Repository<AgentDocument>>();
    expectTypeOf<AgentDocumentRepository>().toHaveProperty('getByDocumentType');
  });

  it('ConversationMessageRepository has domain-specific methods', () => {
    expectTypeOf<ConversationMessageRepository>().toMatchTypeOf<Repository<ConversationMessage>>();
    expectTypeOf<ConversationMessageRepository>().toHaveProperty('getBySessionId');
    expectTypeOf<ConversationMessageRepository>().toHaveProperty('getLatestBySessionId');
  });

  it('MemoryEntryRepository has category, tag, embedding, and access queries', () => {
    expectTypeOf<MemoryEntryRepository>().toMatchTypeOf<Repository<MemoryEntry>>();
    expectTypeOf<MemoryEntryRepository>().toHaveProperty('getByCategory');
    expectTypeOf<MemoryEntryRepository>().toHaveProperty('getByTags');
    expectTypeOf<MemoryEntryRepository>().toHaveProperty('getBySourceSession');
    expectTypeOf<MemoryEntryRepository>().toHaveProperty('getAllEmbeddings');
    expectTypeOf<MemoryEntryRepository>().toHaveProperty('recordAccess');
  });

  it('CredentialBindingRepository has target and active queries', () => {
    expectTypeOf<CredentialBindingRepository>().toMatchTypeOf<Repository<CredentialBinding>>();
    expectTypeOf<CredentialBindingRepository>().toHaveProperty('getBySecretId');
    expectTypeOf<CredentialBindingRepository>().toHaveProperty('getByTarget');
    expectTypeOf<CredentialBindingRepository>().toHaveProperty('getActive');
  });

  it('ScheduledTaskRepository has enabled and due-by queries', () => {
    expectTypeOf<ScheduledTaskRepository>().toMatchTypeOf<Repository<ScheduledTask>>();
    expectTypeOf<ScheduledTaskRepository>().toHaveProperty('getEnabled');
    expectTypeOf<ScheduledTaskRepository>().toHaveProperty('getDueBy');
  });

  it('RuntimeEventLogRepository has run, type, and time range queries', () => {
    expectTypeOf<RuntimeEventLogRepository>().toMatchTypeOf<Repository<RuntimeEventLogRecord>>();
    expectTypeOf<RuntimeEventLogRepository>().toHaveProperty('getByRunId');
    expectTypeOf<RuntimeEventLogRepository>().toHaveProperty('getByType');
    expectTypeOf<RuntimeEventLogRepository>().toHaveProperty('getByTimeRange');
  });
});
