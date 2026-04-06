import { describe, it, expect } from 'vitest';
import { SCHEMA_VERSIONS } from '@/lib/db/schema';

describe('SCHEMA_VERSIONS', () => {
  it('exports a version map', () => {
    expect(SCHEMA_VERSIONS).toBeDefined();
    expect(typeof SCHEMA_VERSIONS).toBe('object');
  });

  it('has fourteen versions', () => {
    expect(Object.keys(SCHEMA_VERSIONS)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14']);
  });

  it('version 14 adds inboxItemStates table', () => {
    const tables = Object.keys(SCHEMA_VERSIONS[14]);
    expect(tables).toContain('inboxItemStates');
    expect(SCHEMA_VERSIONS[14].inboxItemStates).toContain('&id');
    expect(SCHEMA_VERSIONS[14].inboxItemStates).toContain('state');
    expect(SCHEMA_VERSIONS[14].inboxItemStates).toContain('updatedAt');
  });

  it('version 13 adds marketplaceSkillEmbeddings table', () => {
    const tables = Object.keys(SCHEMA_VERSIONS[13]);
    expect(tables).toContain('marketplaceSkillEmbeddings');
    expect(SCHEMA_VERSIONS[13].marketplaceSkillEmbeddings).toContain('&id');
    expect(SCHEMA_VERSIONS[13].marketplaceSkillEmbeddings).toContain('sourceRepositoryId');
    expect(SCHEMA_VERSIONS[13].marketplaceSkillEmbeddings).toContain('model');
  });

  it('version 10 adds skill workspace tables', () => {
    const tables = Object.keys(SCHEMA_VERSIONS[10]);
    expect(tables).toContain('skillWorkspaces');
    expect(tables).toContain('skillWorkspaceArtifacts');
    expect(tables).toContain('skillWorkspaceApprovalRefs');
    expect(SCHEMA_VERSIONS[10].skillWorkspaces).toContain('&id');
    expect(SCHEMA_VERSIONS[10].skillWorkspaces).toContain('skillId');
    expect(SCHEMA_VERSIONS[10].skillWorkspaces).toContain('status');
    expect(SCHEMA_VERSIONS[10].skillWorkspaceArtifacts).toContain('&id');
    expect(SCHEMA_VERSIONS[10].skillWorkspaceArtifacts).toContain('workspaceId');
    expect(SCHEMA_VERSIONS[10].skillWorkspaceArtifacts).toContain('skillId');
    expect(SCHEMA_VERSIONS[10].skillWorkspaceApprovalRefs).toContain('&id');
    expect(SCHEMA_VERSIONS[10].skillWorkspaceApprovalRefs).toContain('workspaceId');
    expect(SCHEMA_VERSIONS[10].skillWorkspaceApprovalRefs).toContain('approvalId');
  });

  it('version 8 adds mcpServerExposureConfigs table', () => {
    const tables = Object.keys(SCHEMA_VERSIONS[8]);
    expect(tables).toContain('mcpServerExposureConfigs');
    expect(SCHEMA_VERSIONS[8].mcpServerExposureConfigs).toContain('&id');
    expect(SCHEMA_VERSIONS[8].mcpServerExposureConfigs).toContain('updatedAt');
  });

  it('version 7 adds MCP tables', () => {
    const tables = Object.keys(SCHEMA_VERSIONS[7]);
    expect(tables).toContain('mcpServerConfigs');
    expect(tables).toContain('mcpCapabilityCache');
    expect(SCHEMA_VERSIONS[7].mcpServerConfigs).toContain('&id');
    expect(SCHEMA_VERSIONS[7].mcpServerConfigs).toContain('name');
    expect(SCHEMA_VERSIONS[7].mcpServerConfigs).toContain('enabled');
    expect(SCHEMA_VERSIONS[7].mcpCapabilityCache).toContain('&id');
    expect(SCHEMA_VERSIONS[7].mcpCapabilityCache).toContain('serverId');
  });

  it('version 5 adds skill domain tables', () => {
    const tables = Object.keys(SCHEMA_VERSIONS[5]);
    expect(tables).toContain('skillDefinitions');
    expect(tables).toContain('skillVersions');
    expect(tables).toContain('skillInstances');
    expect(tables).toContain('secretBindings');
    expect(SCHEMA_VERSIONS[5].skillDefinitions).toContain('&id');
    expect(SCHEMA_VERSIONS[5].skillDefinitions).toContain('[workspaceId+slug]');
    expect(SCHEMA_VERSIONS[5].skillVersions).toContain('[workspaceId+skillDefinitionId+version]');
    expect(SCHEMA_VERSIONS[5].skillInstances).toContain('[workspaceId+instanceKey]');
    expect(SCHEMA_VERSIONS[5].secretBindings).toContain('[workspaceId+skillInstanceId+requirementKey]');
  });

  it('version 6 adds filesystemHandles table', () => {
    const tables = Object.keys(SCHEMA_VERSIONS[6]);
    expect(tables).toContain('filesystemHandles');
    expect(SCHEMA_VERSIONS[6].filesystemHandles).toContain('&id');
    expect(SCHEMA_VERSIONS[6].filesystemHandles).toContain('kind');
    expect(SCHEMA_VERSIONS[6].filesystemHandles).toContain('*grantedToSkillIds');
  });

  it('version 1 declares all 25 tables', () => {
    const tables = Object.keys(SCHEMA_VERSIONS[1]);
    expect(tables).toHaveLength(25);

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
      'skillUpdateRecords',
      'repositorySources',
      'secretRecords',
      'credentialBindings',
      'approvalRequests',
      'approvalDecisions',
      'scheduledTasks',
      'scheduledRuns',
      'syncOperations',
      'deviceRecords',
      'voiceSessions',
      'agentChangeLogs',
      'syncChangeRecords',
    ];

    for (const table of expected) {
      expect(tables).toContain(table);
    }
  });

  it('version 2 adds oauthTokens table', () => {
    const tables = Object.keys(SCHEMA_VERSIONS[2]);
    expect(tables).toHaveLength(26);
    expect(tables).toContain('oauthTokens');
    expect(SCHEMA_VERSIONS[2].oauthTokens).toContain('&id');
    expect(SCHEMA_VERSIONS[2].oauthTokens).toContain('skillId');
    expect(SCHEMA_VERSIONS[2].oauthTokens).toContain('providerId');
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

  it('marketplaceCachedMeta uses composite primary key', () => {
    const idx = SCHEMA_VERSIONS[1].marketplaceCachedMeta;
    expect(idx).toContain('&[sourceRepositoryId+skillSlug]');
  });

  it('repositorySources uses id as primary key', () => {
    const idx = SCHEMA_VERSIONS[1].repositorySources;
    expect(idx).toContain('&id');
    expect(idx).toContain('remoteUrl');
  });

  it('all tables have a unique primary key', () => {
    for (const [table, idx] of Object.entries(SCHEMA_VERSIONS[1])) {
      expect(idx, `${table} must have a unique primary key (&)`).toMatch(/&/);
    }
  });
});
