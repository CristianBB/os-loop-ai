import { describe, it, expect } from 'vitest';
import { SCHEMA_VERSIONS } from '@/lib/db/schema';

describe('SCHEMA_VERSIONS', () => {
  it('exports a version map', () => {
    expect(SCHEMA_VERSIONS).toBeDefined();
    expect(typeof SCHEMA_VERSIONS).toBe('object');
  });

  it('has version 1', () => {
    expect(SCHEMA_VERSIONS[1]).toBeDefined();
  });

  it('version 1 declares all 20 tables', () => {
    const tables = Object.keys(SCHEMA_VERSIONS[1]);
    expect(tables).toHaveLength(20);

    const expected = [
      'agentDocuments',
      'conversationSessions',
      'conversationMessages',
      'checkpointSummaries',
      'memoryEntries',
      'agentRuns',
      'agentRunSteps',
      'runtimeEventLogs',
      'skillPackages',
      'skillDrafts',
      'installedSkillRecords',
      'marketplaceCachedMeta',
      'secretRecords',
      'credentialBindings',
      'approvalRequests',
      'approvalDecisions',
      'scheduledTasks',
      'scheduledRuns',
      'syncOperations',
      'deviceRecords',
    ];

    for (const table of expected) {
      expect(tables).toContain(table);
    }
  });

  it('agentDocuments has expected indexes', () => {
    const idx = SCHEMA_VERSIONS[1].agentDocuments;
    expect(idx).toContain('&id');
    expect(idx).toContain('documentType');
    expect(idx).toContain('updatedAt');
  });

  it('conversationMessages has sessionId index', () => {
    const idx = SCHEMA_VERSIONS[1].conversationMessages;
    expect(idx).toContain('&id');
    expect(idx).toContain('sessionId');
  });

  it('memoryEntries has multi-entry tags index', () => {
    const idx = SCHEMA_VERSIONS[1].memoryEntries;
    expect(idx).toContain('*tags');
    expect(idx).toContain('category');
  });

  it('installedSkillRecords uses skillId as primary key', () => {
    const idx = SCHEMA_VERSIONS[1].installedSkillRecords;
    expect(idx).toContain('&skillId');
  });

  it('marketplaceCachedMeta uses marketplaceId as primary key', () => {
    const idx = SCHEMA_VERSIONS[1].marketplaceCachedMeta;
    expect(idx).toContain('&marketplaceId');
  });

  it('all tables have a unique primary key', () => {
    for (const [table, idx] of Object.entries(SCHEMA_VERSIONS[1])) {
      expect(idx, `${table} must have a unique primary key (&)`).toMatch(/&\w+/);
    }
  });
});
