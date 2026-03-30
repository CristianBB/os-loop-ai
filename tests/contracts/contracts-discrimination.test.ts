import { describe, it, expect } from 'vitest';
import type {
  IsoDateString,
  UUIDv7,
  ConversationMessageContentBlock,
  RuntimeEvent,
} from '@/types';

const ts = '2025-01-15T10:30:00.000Z' as IsoDateString;
const id = '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7;

// --- Helpers that perform type narrowing via switch ---

function narrowContentBlock(block: ConversationMessageContentBlock): string {
  switch (block.type) {
    case 'text':
      return `text:${block.text}`;
    case 'tool_activity_reference':
      return `tool:${block.toolId}:${block.executionId}`;
    case 'skill_activity_reference':
      return `skill:${block.skillId}:${block.executionId}`;
    case 'marketplace_activity_reference':
      return `marketplace:${block.searchId}`;
    case 'system_note':
      return `note:${block.severity}:${block.note}`;
    case 'voice_transcript_reference':
      return `voice:${block.transcriptId}`;
    case 'skill_setup_reference':
      return `skill_setup:${block.skillId}:${block.requiredBindings.length}`;
  }
}

function narrowRuntimeEvent(e: RuntimeEvent): string {
  switch (e.type) {
    case 'run.created': return `created:${e.payload.sessionId}`;
    case 'run.status': return `status:${e.payload.status}`;
    case 'run.completed': return `completed:${e.payload.summary}`;
    case 'run.failed': return `failed:${e.payload.error}`;
    case 'thinking.started': return 'thinking-start';
    case 'thinking.updated': return `thinking:${e.payload.summary}`;
    case 'thinking.completed': return 'thinking-done';
    case 'tool.started': return `tool-start:${e.payload.toolName}`;
    case 'tool.progress': return `tool-progress:${e.payload.progress}`;
    case 'tool.completed': return `tool-done:${e.payload.toolId}`;
    case 'tool.failed': return `tool-fail:${e.payload.error}`;
    case 'skill.started': return `skill-start:${e.payload.skillName}`;
    case 'skill.progress': return `skill-progress:${e.payload.progress}`;
    case 'skill.completed': return `skill-done:${e.payload.skillId}`;
    case 'skill.failed': return `skill-fail:${e.payload.error}`;
    case 'marketplace.search.started': return `mp-search:${e.payload.query}`;
    case 'marketplace.search.completed': return `mp-results:${e.payload.resultCount}`;
    case 'skill.install.started': return `install-start:${e.payload.skillName}`;
    case 'skill.install.completed': return `install-done:${e.payload.version}`;
    case 'skill.generate.started': return `gen-start:${e.payload.description}`;
    case 'skill.generate.completed': return `gen-done:${e.payload.skillName}`;
    case 'skill.sandbox.started': return `sandbox-start:${e.payload.skillId}`;
    case 'skill.sandbox.failed': return `sandbox-fail:${e.payload.error}`;
    case 'skill.llm.called': return `llm-called:${e.payload.purposeId}`;
    case 'skill.oauth.initiated': return `oauth:${e.payload.providerId}`;
    case 'skill.oauth.refreshed': return `oauth-refreshed:${e.payload.providerId}`;
    case 'skill.oauth.refresh_failed': return `oauth-refresh-fail:${e.payload.error}`;
    case 'skill.tool.registered': return `tool-reg:${e.payload.toolName}`;
    case 'skill.setup.required': return `setup:${e.payload.skillName}`;
    case 'approval.created': return `approval-created:${e.payload.requestId}`;
    case 'approval.requested': return `approval:${e.payload.action}`;
    case 'approval.resolved': return `resolved:${e.payload.decision}`;
    case 'approval.consumed': return `consumed:${e.payload.decision}:${e.payload.success}`;
    case 'assistant.message.started': return `msg-start:${e.payload.messageId}`;
    case 'assistant.message.delta': return `msg-delta:${e.payload.content}`;
    case 'assistant.message.completed': return `msg-done:${e.payload.finalContent}`;
    case 'memory.persisted': return `memory:${e.payload.memoryId}`;
    case 'conversation.compacted': return `compacted:${e.payload.checkpointId}`;
    case 'document.changed': return `doc-changed:${e.payload.documentId}`;
    case 'document.rolledback': return `doc-rolled:${e.payload.documentId}`;
    case 'run.paused': return `paused:${e.payload.reason}`;
    case 'run.resumed': return `resumed:${e.payload.approvalRequestId}`;
    case 'run.interrupted': return `interrupted:${e.payload.reason}`;
    case 'run.cancelled': return `cancelled:${e.payload.reason}`;
    case 'run.checkpoint': return `checkpoint:${e.payload.phase}`;
    case 'voice.state.changed': return `voice:${e.payload.state}`;
    case 'filesystem.permission_required': return `fs-perm:${e.payload.handleId}`;
    case 'filesystem.handle_missing': return `fs-missing:${e.payload.handleId}`;
    case 'filesystem.handle_opened': return `fs-opened:${e.payload.name}`;
    case 'filesystem.handle_revoked': return `fs-revoked:${e.payload.reason}`;
    case 'wake_lock.acquired': return `wake-acquired:${e.payload.runId}`;
    case 'wake_lock.released': return `wake-released:${e.payload.reason}`;
    case 'wake_lock.rejected': return `wake-rejected:${e.payload.error}`;
    case 'wake_lock.reacquired': return `wake-reacquired:${e.payload.runId}`;
    case 'scheduler.task_triggered': return `sched-triggered:${e.payload.taskId}`;
    case 'scheduler.task_catchup_executed': return `sched-catchup:${e.payload.taskId}`;
    case 'scheduler.task_created': return `sched-created:${e.payload.taskId}`;
    case 'scheduler.task_updated': return `sched-updated:${e.payload.taskId}`;
    case 'scheduler.task_deleted': return `sched-deleted:${e.payload.taskId}`;
    case 'mcp.server.connected': return `mcp-connected:${e.payload.serverId}`;
    case 'mcp.server.disconnected': return `mcp-disconnected:${e.payload.serverId}`;
    case 'mcp.server.error': return `mcp-error:${e.payload.serverId}`;
    case 'mcp.tool.called': return `mcp-tool:${e.payload.toolName}`;
    case 'mcp.capabilities.discovered': return `mcp-caps:${e.payload.serverId}`;
    case 'mcp-server.started': return 'mcp-server-started';
    case 'mcp-server.stopped': return 'mcp-server-stopped';
    case 'mcp-server.tool.called': return `mcp-srv-tool:${e.payload.toolName}`;
    case 'mcp-server.tool.denied': return `mcp-srv-denied:${e.payload.toolName}`;
    case 'mcp-server.resource.read': return `mcp-srv-read:${e.payload.uri}`;
    case 'mcp-server.resource.denied': return `mcp-srv-res-denied:${e.payload.uri}`;
    case 'mcp.server_addition_requested': return `mcp-add:${e.payload.proposedName}`;
    case 'policy.evaluated': return `policy:${e.payload.action}`;
    case 'environment.state.refreshed': return `env:${e.payload.mcpServerCount}`;
    case 'system.tool.inventory.updated': return `sys-inv:${e.payload.runId}`;
    case 'system.tool.install.started': return `sys-install-start:${e.payload.toolId}`;
    case 'system.tool.install.progress': return `sys-install-progress:${e.payload.toolId}`;
    case 'system.tool.install.completed': return `sys-install-done:${e.payload.toolId}`;
    case 'system.tool.install.failed': return `sys-install-fail:${e.payload.toolId}`;
    case 'system.command.started': return `cmd-start:${e.payload.command}`;
    case 'system.command.stdout': return `cmd-stdout:${e.payload.runId}`;
    case 'system.command.stderr': return `cmd-stderr:${e.payload.runId}`;
    case 'system.command.completed': return `cmd-done:${e.payload.exitCode}`;
    case 'system.command.failed': return `cmd-fail:${e.payload.error}`;
    case 'system.command.terminated': return `cmd-term:${e.payload.runId}`;
    case 'system.command.permission.prompted': return `perm-prompted:${e.payload.requestId}`;
    case 'system.command.permission.allowed_once': return `perm-once:${e.payload.requestId}`;
    case 'system.command.permission.allowed_and_whitelisted': return `perm-wl:${e.payload.ruleId}`;
    case 'system.command.permission.rejected': return `perm-rejected:${e.payload.code}`;
    case 'system.command.whitelist.updated': return `wl-updated:${e.payload.action}`;
    case 'bridge.runtime.updated': return `bridge-rt:${e.payload.trayModeEnabled}`;
    case 'bridge.job.updated': return `bridge-job:${e.payload.jobId}`;
    case 'bridge.job.unrecoverable': return `bridge-unrecoverable:${e.payload.jobId}`;
  }
}

// --- Tests ---

describe('ConversationMessageContentBlock discrimination', () => {
  const blocks: ConversationMessageContentBlock[] = [
    { type: 'text', text: 'Hello' },
    { type: 'tool_activity_reference', toolId: 'search', executionId: 'e1' },
    { type: 'skill_activity_reference', skillId: 'sum', executionId: 'e2' },
    { type: 'marketplace_activity_reference', searchId: 's1' },
    { type: 'system_note', note: 'Warning', severity: 'warning' },
    { type: 'voice_transcript_reference', transcriptId: 't1' },
    { type: 'skill_setup_reference', skillId: 's1', skillName: 'Gmail', requiredBindings: [{ name: 'Client ID', scope: 'google_client_id', description: 'OAuth client ID', required: true }] },
  ];

  it.each(blocks.map((b, i) => [b.type, b, i] as const))('narrows %s correctly', (_type, block) => {
    const result = narrowContentBlock(block);
    expect(result).toBeTruthy();
    expect(typeof result).toBe('string');
    expect(result.length).toBeGreaterThan(0);
  });
});

describe('RuntimeEvent discrimination', () => {
  const makeEvent = <T extends RuntimeEvent['type']>(
    type: T,
    payload: Extract<RuntimeEvent, { type: T }>['payload'],
  ): Extract<RuntimeEvent, { type: T }> =>
    ({ eventId: id, runId: id, timestamp: ts, type, payload }) as Extract<RuntimeEvent, { type: T }>;

  const events: RuntimeEvent[] = [
    makeEvent('run.created', { sessionId: 's1', trigger: 'user_message' }),
    makeEvent('run.status', { status: 'planning', message: 'Thinking...' }),
    makeEvent('run.completed', { summary: 'Done', toolCallsExecuted: 3, duration: 5000 }),
    makeEvent('run.failed', { error: 'timeout', recoverable: true, partialResults: false }),
    makeEvent('thinking.started', {}),
    makeEvent('thinking.updated', { summary: 'Considering tools...' }),
    makeEvent('thinking.completed', {}),
    makeEvent('tool.started', { toolId: 't1', toolName: 'Search', args: {} }),
    makeEvent('tool.progress', { toolId: 't1', progress: 50, message: 'Halfway' }),
    makeEvent('tool.completed', { toolId: 't1', toolName: 'Search', result: {}, duration: 100 }),
    makeEvent('tool.failed', { toolId: 't1', toolName: 'Search', error: 'timeout', duration: 5000 }),
    makeEvent('skill.started', { skillId: 's1', skillName: 'Summarizer' }),
    makeEvent('skill.progress', { skillId: 's1', progress: 75, message: 'Almost' }),
    makeEvent('skill.completed', { skillId: 's1', result: {}, duration: 200 }),
    makeEvent('skill.failed', { skillId: 's1', error: 'crash', duration: 100 }),
    makeEvent('marketplace.search.started', { query: 'search tool' }),
    makeEvent('marketplace.search.completed', { resultCount: 5, results: [], sourcesSummary: [] }),
    makeEvent('skill.install.started', { skillId: 's1', skillName: 'Search', sourceRepositoryId: 'src-1', sourceRepositoryUrl: 'https://repo.example.com' }),
    makeEvent('skill.install.completed', { skillId: 's1', skillName: 'Search', version: '1.0.0', sourceRepositoryId: 'src-1', sourceRepositoryUrl: 'https://repo.example.com' }),
    makeEvent('skill.generate.started', { description: 'A summarizer', fallbackAfterSearch: false }),
    makeEvent('skill.generate.completed', { skillId: 's1', skillName: 'Summarizer' }),
    makeEvent('skill.sandbox.started', { skillId: 's1', skillName: 'Summarizer', isolation: 'standard' }),
    makeEvent('skill.sandbox.failed', { skillId: 's1', error: 'sandbox error' }),
    makeEvent('skill.llm.called', { skillId: 's1', purposeId: 'summarize', tokensUsed: { prompt: 100, completion: 50 } }),
    makeEvent('skill.oauth.initiated', { skillId: 's1', providerId: 'google' }),
    makeEvent('skill.oauth.refreshed', { skillId: 's1', providerId: 'google' }),
    makeEvent('skill.oauth.refresh_failed', { skillId: 's1', providerId: 'google', error: 'expired' }),
    makeEvent('skill.tool.registered', { skillId: 's1', toolName: 'my-tool' }),
    makeEvent('skill.setup.required', { skillId: 's1', skillName: 'gmail', requiredBindings: [{ name: 'key', scope: 'api', description: '', required: true }] }),
    makeEvent('run.paused', { runId: id, reason: 'approval' }),
    makeEvent('run.resumed', { runId: id, approvalRequestId: id }),
    makeEvent('run.interrupted', { runId: id, reason: 'user', checkpointId: null }),
    makeEvent('run.cancelled', { runId: id, reason: 'user' }),
    makeEvent('run.checkpoint', { runId: id, checkpointId: 'cp1', phase: 'analysis', iteration: 1 }),
    makeEvent('approval.created', { requestId: id, runId: id, action: 'delete', reason: 'cleanup' }),
    makeEvent('approval.requested', { requestId: id, action: 'delete', reason: 'cleanup', options: ['yes'] }),
    makeEvent('approval.resolved', { decision: 'yes', resolvedBy: 'user' }),
    makeEvent('approval.consumed', { requestId: id, runId: id, decision: 'approved', success: true }),
    makeEvent('document.changed', { changeLogId: 'cl1', documentType: 'agent_profile', documentId: 'd1', initiatedBy: 'agent' }),
    makeEvent('document.rolledback', { changeLogId: 'cl1', documentType: 'agent_profile', documentId: 'd1' }),
    makeEvent('assistant.message.started', { messageId: 'm1' }),
    makeEvent('assistant.message.delta', { messageId: 'm1', content: 'Hello' }),
    makeEvent('assistant.message.completed', { messageId: 'm1', finalContent: 'Hello world' }),
    makeEvent('memory.persisted', { memoryId: 'm1', category: 'episodic', summary: 'test' }),
    makeEvent('conversation.compacted', { checkpointId: 'c1', messagesCompacted: 20 }),
    makeEvent('voice.state.changed', { voiceSessionId: 'vs-1', state: 'listening', metadata: null }),
    makeEvent('filesystem.permission_required', { handleId: 'h1', handleName: 'file.txt', skillId: 's1', mode: 'read' }),
    makeEvent('filesystem.handle_missing', { handleId: 'h1', skillId: 's1', operation: 'read' }),
    makeEvent('filesystem.handle_opened', { handleId: 'h1', name: 'file.txt', kind: 'file', skillId: 's1' }),
    makeEvent('filesystem.handle_revoked', { handleId: 'h1', reason: 'user' }),
    makeEvent('wake_lock.acquired', { runId: id }),
    makeEvent('wake_lock.released', { runId: id, reason: 'explicit' }),
    makeEvent('wake_lock.rejected', { runId: id, error: 'not supported' }),
    makeEvent('wake_lock.reacquired', { runId: id }),
    makeEvent('scheduler.task_triggered', { taskId: 't1', taskName: 'backup', runId: id, scheduledAt: ts, triggerType: 'scheduled' }),
    makeEvent('scheduler.task_catchup_executed', { taskId: 't1', taskName: 'backup', missedRunCount: 2, runIds: [], oldestMissedAt: ts, policy: 'skip' }),
    makeEvent('scheduler.task_created', { taskId: 't1', taskName: 'backup', scheduleType: 'cron', enabled: true }),
    makeEvent('scheduler.task_updated', { taskId: 't1', taskName: 'backup', changes: ['schedule'] }),
    makeEvent('scheduler.task_deleted', { taskId: 't1', taskName: 'backup' }),
    makeEvent('mcp.server.connected', { serverId: 'srv1', serverName: 'Tools', toolCount: 5, resourceCount: 0, promptCount: 0 }),
    makeEvent('mcp.server.disconnected', { serverId: 'srv1', serverName: 'Tools', reason: 'timeout' }),
    makeEvent('mcp.server.error', { serverId: 'srv1', serverName: 'Tools', error: 'connect failed' }),
    makeEvent('mcp.tool.called', { serverId: 'srv1', serverName: 'Tools', toolName: 'search', argsSanitized: {}, resultSummary: '', duration: 100, success: true, error: null }),
    makeEvent('mcp.capabilities.discovered', { serverId: 'srv1', serverName: 'Tools', toolCount: 5, resourceCount: 0, promptCount: 0 }),
    makeEvent('mcp-server.started', {}),
    makeEvent('mcp-server.stopped', {}),
    makeEvent('mcp-server.tool.called', { toolName: 'echo', argsSanitized: {}, resultSummary: 'ok', duration: 10, success: true, error: null }),
    makeEvent('mcp-server.tool.denied', { toolName: 'echo', reason: 'unauthorized' }),
    makeEvent('mcp-server.resource.read', { uri: 'file://a.txt' }),
    makeEvent('mcp-server.resource.denied', { uri: 'file://a.txt', reason: 'forbidden' }),
    makeEvent('mcp.server_addition_requested', { proposedName: 'New', proposedUrl: 'http://localhost', proposedTransportType: 'sse', reason: 'needed' }),
    makeEvent('policy.evaluated', { action: 'run_tool', contextSummary: {}, decision: 'allow', reasonCode: 'whitelisted', matchedRule: 'r1' }),
    makeEvent('environment.state.refreshed', { mcpServerCount: 1, filesystemHandleCount: 0, schedulerTaskCount: 0, wakeLockActive: false }),
    makeEvent('system.tool.inventory.updated', { runId: id }),
    makeEvent('system.tool.install.started', { runId: id, toolId: 'git', displayName: 'Git' }),
    makeEvent('system.tool.install.progress', { runId: id, toolId: 'git', progress: 50, message: 'Installing...' }),
    makeEvent('system.tool.install.completed', { runId: id, toolId: 'git', displayName: 'Git', version: '2.40' }),
    makeEvent('system.tool.install.failed', { runId: id, toolId: 'git', error: 'not found' }),
    makeEvent('system.command.started', { runId: id, command: 'git', args: ['status'] }),
    makeEvent('system.command.stdout', { runId: id, chunk: 'output' }),
    makeEvent('system.command.stderr', { runId: id, chunk: 'warning' }),
    makeEvent('system.command.completed', { runId: id, exitCode: 0 }),
    makeEvent('system.command.failed', { runId: id, error: 'crash', exitCode: 1 }),
    makeEvent('system.command.terminated', { runId: id }),
    makeEvent('system.command.permission.prompted', { requestId: id, command: 'rm', args: ['-rf'], reason: 'cleanup' }),
    makeEvent('system.command.permission.allowed_once', { requestId: id, runId: id }),
    makeEvent('system.command.permission.allowed_and_whitelisted', { requestId: id, runId: id, ruleId: 'r1' }),
    makeEvent('system.command.permission.rejected', { requestId: id, code: 'rejected_by_user', message: 'no' }),
    makeEvent('system.command.whitelist.updated', { action: 'added', ruleId: 'r1' }),
    makeEvent('bridge.runtime.updated', { trayModeEnabled: false, commandWhitelistCount: 3 }),
    makeEvent('bridge.job.updated', { jobId: '', status: '', updatedAt: '' }),
    makeEvent('bridge.job.unrecoverable', { jobId: '', reason: '' }),
  ];

  it('covers all 92 event types', () => {
    expect(events).toHaveLength(92);
  });

  it.each(events.map((e) => [e.type, e] as const))('narrows %s', (_type, event) => {
    expect(narrowRuntimeEvent(event)).toBeTruthy();
  });
});
