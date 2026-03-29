import type { LlmProvider, AgentSettings, SkillWorkspaceSupport } from '@/types';
import type { BridgeStatus, BridgeCapabilityName, BridgeActivationState } from '@/lib/bridge/contracts';

export type CapabilityState = 'active' | 'not_configured' | 'unavailable';

export interface CapabilityEntry {
  name: string;
  state: CapabilityState;
  detail: string;
}

export interface McpServerSummaryEntry {
  serverId: string;
  serverName: string;
  status: string;
  toolCount: number;
}

export interface RuntimeCapabilitySnapshot {
  llmProvider: CapabilityEntry;
  voice: CapabilityEntry;
  memory: CapabilityEntry;
  vault: CapabilityEntry;
  scheduler: CapabilityEntry;
  marketplace: CapabilityEntry;
  sync: CapabilityEntry;
  wakeLock: CapabilityEntry;
  bridge: CapabilityEntry;
  systemInfo: CapabilityEntry;
  systemTools: CapabilityEntry;
  toolInstallationPossible: boolean;
  commandExecutionPossible: boolean;
  osInfoSource: 'bridge' | 'browser_fallback';
  bridgeVersion: string | null;
  bridgeCapabilities: readonly string[];
  discoveryPort: number | null;
  bridgeConfiguredPort: number | null;
  bridgeActivationState: BridgeActivationState;
  bridgeConfiguredByUser: boolean;
  bridgeAutoReconnectEnabled: boolean;
  bridgeWillAutoReconnect: boolean;
  sessionValid: boolean;
  bridgeConnected: boolean;
  bridgeRawStatus: BridgeStatus;
  tools: Array<{ name: string; description: string }>;
  skills: Array<{ name: string; description: string; capabilities: string[]; workspaceSupport: SkillWorkspaceSupport }>;
  activeWorkspaces: Array<{ workspaceId: string; skillId: string; skillName: string; name: string; status: string; currentPhase: string | null }>;
  activeWorkspaceRuns: Array<{
    runId: string;
    workspaceId: string;
    skillId: string;
    status: string;
    currentPhase: string | null;
    currentStep: string | null;
    waitingFor: { kind: string; prompt: string | null };
    recovery: { recoverable: boolean; dirty: boolean };
  }>;
  pendingUserInputRequestCount: number;
  activeBridgeJobCount: number;
  mcpServers: McpServerSummaryEntry[];
  filesystemHandleCount: number;
  schedulerTaskCount: number;
  onboardingStage: string;
  locale: string;
  pendingApprovalCount: number;
}

export interface RuntimeCapabilitySnapshotInput {
  llmProvider: LlmProvider;
  settings: AgentSettings | null;
  toolSummaries: Array<{ id: string; name: string; description: string }>;
  skillSummaries: Array<{
    id: string;
    name: string;
    description: string;
    capabilities: string[];
    inputSchema: Record<string, unknown>;
    workspaceSupport?: SkillWorkspaceSupport;
  }>;
  activeWorkspaces?: Array<{ workspaceId: string; skillId: string; skillName: string; name: string; status: string; currentPhase: string | null }>;
  activeWorkspaceRuns?: Array<{
    runId: string;
    workspaceId: string;
    skillId: string;
    status: string;
    currentPhase: string | null;
    currentStep: string | null;
    waitingFor: { kind: string; prompt: string | null };
    recovery: { recoverable: boolean; dirty: boolean };
  }>;
  pendingUserInputRequestCount?: number;
  activeBridgeJobCount?: number;
  memoryCount: number;
  hasApiKey: boolean;
  vaultHasSecrets: boolean;
  onboardingStage: string;
  locale: string;
  pendingApprovalCount: number;
  wakeLockAvailable?: boolean;
  mcpServers?: McpServerSummaryEntry[];
  filesystemHandleCount?: number;
  schedulerTaskCount?: number;
  schedulerTaskNames?: string[];
  bridgeStatus?: BridgeStatus;
  bridgeVersion?: string | null;
  bridgeCapabilities?: readonly BridgeCapabilityName[];
  bridgePort?: number | null;
  bridgeConfiguredPort?: number | null;
  bridgeActivationState?: BridgeActivationState;
  bridgeConfiguredByUser?: boolean;
  bridgeAutoReconnectEnabled?: boolean;
  bridgeSessionValid?: boolean;
  bridgeConnected?: boolean;
  systemToolCount?: number;
}

function buildBridgeCapabilityEntry(
  status: BridgeStatus,
  connected: boolean,
  version: string | null,
  capabilities: readonly BridgeCapabilityName[],
): CapabilityEntry {
  if (status === 'available' && connected) {
    const capList = capabilities.length > 0 ? ` (${capabilities.join(', ')})` : '';
    return {
      name: 'Bridge',
      state: 'active',
      detail: `OS Loop Bridge v${version ?? 'unknown'} connected${capList}`,
    };
  }

  if (status === 'outdated') {
    return {
      name: 'Bridge',
      state: 'unavailable',
      detail: 'OS Loop Bridge detected but uses an incompatible protocol version. Please update the bridge.',
    };
  }

  if (status === 'handshake_failed') {
    return {
      name: 'Bridge',
      state: 'unavailable',
      detail: 'OS Loop Bridge detected but handshake failed. Try restarting the bridge.',
    };
  }

  if (status === 'session_expired') {
    return {
      name: 'Bridge',
      state: 'unavailable',
      detail: 'OS Loop Bridge session expired. Reconnecting may resolve this.',
    };
  }

  if (status === 'not_running') {
    return {
      name: 'Bridge',
      state: 'not_configured',
      detail: 'OS Loop Bridge is installed but not running. Launch it to expand capabilities.',
    };
  }

  if (status === 'not_installed') {
    return {
      name: 'Bridge',
      state: 'not_configured',
      detail: 'OS Loop Bridge not installed. Install it to expand capabilities beyond browser limits.',
    };
  }

  // unknown or other
  return {
    name: 'Bridge',
    state: 'not_configured',
    detail: 'OS Loop Bridge not detected.',
  };
}

export function buildRuntimeCapabilitySnapshot(
  input: RuntimeCapabilitySnapshotInput,
): RuntimeCapabilitySnapshot {
  const { llmProvider, settings, memoryCount } = input;
  const isLocalFallback = llmProvider.id === 'local-fallback';
  const caps = llmProvider.capabilities;

  const providerName = settings?.defaultProvider ?? 'unknown';
  const modelName = settings?.model ?? 'unknown';

  const capFeatures: string[] = [];
  if (caps.streaming) capFeatures.push('streaming');
  if (caps.vision) capFeatures.push('vision');
  if (caps.functionCalling) capFeatures.push('function calling');

  const llmProviderEntry: CapabilityEntry = isLocalFallback
    ? {
        name: 'LLM Provider',
        state: 'not_configured',
        detail: 'No LLM provider configured. Add an API key in Settings to enable AI responses.',
      }
    : {
        name: 'LLM Provider',
        state: 'active',
        detail: `${llmProvider.name} ${modelName} (${caps.maxContextTokens.toLocaleString()} context${capFeatures.length > 0 ? ', ' + capFeatures.join(', ') : ''})`,
      };

  const hasVoiceInput = caps.voiceInput !== undefined;
  const hasVoiceOutput = caps.voiceOutput !== undefined;
  const hasRealtime = caps.realtimeConversation !== undefined;
  const hasAnyVoice = hasVoiceInput || hasVoiceOutput || hasRealtime;

  const voiceFeatures: string[] = [];
  if (hasVoiceInput) voiceFeatures.push('input');
  if (hasVoiceOutput) voiceFeatures.push('output');
  if (hasRealtime) voiceFeatures.push('realtime');

  const voiceEntry: CapabilityEntry = hasAnyVoice
    ? {
        name: 'Voice',
        state: 'active',
        detail: `Voice ${voiceFeatures.join(', ')} available via ${providerName}`,
      }
    : {
        name: 'Voice',
        state: 'not_configured',
        detail: 'Voice features available with providers that support them (e.g., OpenAI).',
      };

  const memoryEntry: CapabilityEntry = {
    name: 'Memory',
    state: 'active',
    detail:
      memoryCount > 0
        ? `${memoryCount} entries stored, retrieval enabled`
        : 'Persistent memory system ready, no entries yet',
  };

  const vaultEntry: CapabilityEntry = {
    name: 'Vault',
    state: 'active',
    detail: input.vaultHasSecrets
      ? 'Encrypted storage with stored secrets'
      : 'Encrypted storage available, no secrets stored yet',
  };

  const schedulerEntry: CapabilityEntry = {
    name: 'Scheduler',
    state: 'active',
    detail: 'Background task scheduling available',
  };

  const marketplaceEntry: CapabilityEntry = {
    name: 'Marketplace',
    state: 'active',
    detail: 'Skill discovery and installation available',
  };

  const syncEnabled = settings?.syncPreferences?.enabled === true;
  const syncEntry: CapabilityEntry = syncEnabled
    ? {
        name: 'Sync',
        state: 'active',
        detail: 'Cross-device sync enabled',
      }
    : {
        name: 'Sync',
        state: 'not_configured',
        detail: 'Cross-device sync available but disabled. Enable in Settings.',
      };

  const wakeLockEntry: CapabilityEntry = input.wakeLockAvailable
    ? {
        name: 'Wake Lock',
        state: 'active',
        detail: 'Screen wake lock available. Use device_request_wake_lock tool to prevent device sleep during long tasks.',
      }
    : {
        name: 'Wake Lock',
        state: 'unavailable',
        detail: 'Screen wake lock not available on this device.',
      };

  const bridgeStatus = input.bridgeStatus ?? 'unknown';
  const bridgeConnected = input.bridgeConnected ?? false;
  const bridgeConfiguredByUser = input.bridgeConfiguredByUser ?? settings?.bridgeConfiguredByUser ?? false;
  const bridgeAutoReconnectEnabled = input.bridgeAutoReconnectEnabled ?? settings?.bridgeAutoReconnect ?? false;
  const bridgeActivationState = input.bridgeActivationState
    ?? (bridgeConnected
      ? 'connected'
      : bridgeConfiguredByUser
        ? (bridgeAutoReconnectEnabled ? 'disconnected' : 'manually_disconnected')
        : 'not_configured');
  const bridgeConfiguredPort = input.bridgeConfiguredPort ?? settings?.bridgePort ?? null;
  const bridgeWillAutoReconnect = bridgeConfiguredByUser
    && bridgeAutoReconnectEnabled
    && !bridgeConnected
    && bridgeActivationState !== 'manually_disconnected';
  const bridgeEntry: CapabilityEntry = buildBridgeCapabilityEntry(bridgeStatus, bridgeConnected, input.bridgeVersion ?? null, input.bridgeCapabilities ?? []);

  const bridgeCaps = input.bridgeCapabilities ?? [];
  const hasSystemInfoCap = bridgeConnected && bridgeCaps.includes('system_info');
  const hasSystemToolsCap = bridgeConnected && bridgeCaps.includes('system_tools');

  const systemInfoEntry: CapabilityEntry = hasSystemInfoCap
    ? {
        name: 'System Info',
        state: 'active',
        detail: 'Full OS information available via bridge',
      }
    : {
        name: 'System Info',
        state: 'active',
        detail: 'Browser detection (limited). Connect bridge for full OS information.',
      };

  const systemToolsEntry: CapabilityEntry = hasSystemToolsCap
    ? {
        name: 'System Tools',
        state: 'active',
        detail: input.systemToolCount !== undefined && input.systemToolCount > 0
          ? `${input.systemToolCount} tools discovered via bridge`
          : 'Tool discovery and management available via bridge',
      }
    : {
        name: 'System Tools',
        state: 'unavailable',
        detail: 'System tool discovery, installation, and command execution require the OS Loop Bridge.',
      };

  return {
    llmProvider: llmProviderEntry,
    voice: voiceEntry,
    memory: memoryEntry,
    vault: vaultEntry,
    scheduler: schedulerEntry,
    marketplace: marketplaceEntry,
    sync: syncEntry,
    wakeLock: wakeLockEntry,
    bridge: bridgeEntry,
    systemInfo: systemInfoEntry,
    systemTools: systemToolsEntry,
    toolInstallationPossible: hasSystemToolsCap,
    commandExecutionPossible: hasSystemToolsCap,
    osInfoSource: hasSystemInfoCap ? 'bridge' as const : 'browser_fallback' as const,
    bridgeVersion: input.bridgeVersion ?? null,
    bridgeCapabilities: input.bridgeCapabilities ? [...input.bridgeCapabilities] : [],
    discoveryPort: input.bridgePort ?? null,
    bridgeConfiguredPort,
    bridgeActivationState,
    bridgeConfiguredByUser,
    bridgeAutoReconnectEnabled,
    bridgeWillAutoReconnect,
    sessionValid: input.bridgeSessionValid ?? false,
    bridgeConnected,
    bridgeRawStatus: bridgeStatus,
    tools: input.toolSummaries.map((t) => ({ name: t.name, description: t.description })),
    skills: input.skillSummaries.map((s) => ({
      name: s.name,
      description: s.description,
      capabilities: s.capabilities,
      workspaceSupport: s.workspaceSupport ?? 'none',
    })),
    activeWorkspaces: input.activeWorkspaces ?? [],
    activeWorkspaceRuns: input.activeWorkspaceRuns ?? [],
    pendingUserInputRequestCount: input.pendingUserInputRequestCount ?? 0,
    activeBridgeJobCount: input.activeBridgeJobCount ?? 0,
    mcpServers: input.mcpServers ?? [],
    filesystemHandleCount: input.filesystemHandleCount ?? 0,
    schedulerTaskCount: input.schedulerTaskCount ?? 0,
    onboardingStage: input.onboardingStage,
    locale: input.locale,
    pendingApprovalCount: input.pendingApprovalCount,
  };
}

export function resolveOnboardingStage(
  bootstrapDefinition: { completed?: boolean; onboardingFlow?: unknown } | null | undefined,
): string {
  if (bootstrapDefinition?.completed) return 'onboarding_complete';
  const flow = bootstrapDefinition?.onboardingFlow as { stage?: string } | undefined;
  return flow?.stage ?? 'not_started';
}

export function formatCapabilitySnapshotForPrompt(
  snapshot: RuntimeCapabilitySnapshot,
): string {
  const sections: string[] = ['## Runtime Status'];

  const entries: CapabilityEntry[] = [
    snapshot.llmProvider,
    snapshot.voice,
    snapshot.memory,
    snapshot.vault,
    snapshot.scheduler,
    snapshot.marketplace,
    snapshot.sync,
    snapshot.wakeLock,
    snapshot.bridge,
    snapshot.systemInfo,
    snapshot.systemTools,
  ];

  for (const entry of entries) {
    sections.push(`- ${entry.name}: [${entry.state}] ${entry.detail}`);
  }

  if (snapshot.bridgeConfiguredPort !== null) {
    sections.push(`- Bridge Configured Port: ${snapshot.bridgeConfiguredPort}`);
  }
  sections.push(`- Bridge Activation: ${snapshot.bridgeActivationState}`);
  sections.push(`- Bridge Management: ${snapshot.bridgeConfiguredByUser ? 'configured' : 'not configured'}`);
  sections.push(`- Bridge Auto Reconnect: ${snapshot.bridgeAutoReconnectEnabled ? 'enabled' : 'disabled'}`);
  if (snapshot.bridgeWillAutoReconnect) {
    sections.push('- Bridge Reconnect Behavior: The runtime may wake and reconnect the bridge automatically.');
  }

  if (snapshot.bridgeConnected && snapshot.discoveryPort !== null) {
    sections.push(`- Bridge Port: ${snapshot.discoveryPort}`);
    if (snapshot.bridgeCapabilities.length > 0) {
      sections.push(`- Bridge Capabilities: ${snapshot.bridgeCapabilities.join(', ')}`);
    }
  }

  if (snapshot.bridgeConnected) {
    sections.push(`- Tool Installation: ${snapshot.toolInstallationPossible ? 'available (requires authorization)' : 'unavailable'}`);
    sections.push(`- Command Execution: ${snapshot.commandExecutionPossible ? 'available (requires authorization)' : 'unavailable'}`);
  }
  sections.push(`- OS Info Source: ${snapshot.osInfoSource}`);

  sections.push(`- Onboarding: ${snapshot.onboardingStage}`);
  sections.push(`- Language: ${snapshot.locale}`);
  if (snapshot.pendingApprovalCount > 0) {
    sections.push(`- Pending Approvals: ${snapshot.pendingApprovalCount}`);
  }

  // MCP Servers section
  if (snapshot.mcpServers.length > 0) {
    const serverLines = snapshot.mcpServers
      .map((s) => `- ${s.serverName} [${s.status}] (${s.toolCount} tools)`)
      .join('\n');
    sections.push(`\n### Connected MCP Servers\n${serverLines}`);
  }

  // Filesystem section
  if (snapshot.filesystemHandleCount > 0) {
    sections.push(`- Filesystem Handles: ${snapshot.filesystemHandleCount} granted`);
  }

  // Scheduler section
  if (snapshot.schedulerTaskCount > 0) {
    sections.push(`- Scheduled Tasks: ${snapshot.schedulerTaskCount} active`);
  }

  if (snapshot.tools.length > 0) {
    const toolLines = snapshot.tools
      .map((t) => `- ${t.name}: ${t.description}`)
      .join('\n');
    sections.push(`\n### Registered Tools\n${toolLines}`);
  } else {
    sections.push('\n### Registered Tools\n(none)');
  }

  if (snapshot.skills.length > 0) {
    const skillLines = snapshot.skills
      .map((s) => {
        const caps = s.capabilities.length > 0 ? ` [${s.capabilities.join(', ')}]` : '';
        const ws = s.workspaceSupport !== 'none' ? ` (workspace: ${s.workspaceSupport})` : '';
        return `- ${s.name}: ${s.description}${caps}${ws}`;
      })
      .join('\n');
    sections.push(`\n### Installed Skills\n${skillLines}`);
  } else {
    sections.push('\n### Installed Skills\n(none)');
  }

  if (snapshot.activeWorkspaces.length > 0) {
    const wsLines = snapshot.activeWorkspaces
      .map((w) => `- ${w.name} (skill: ${w.skillName}) [${w.status}]${w.currentPhase ? ` phase: ${w.currentPhase}` : ''}`)
      .join('\n');
    sections.push(`\n### Active Workspaces\n${wsLines}`);
  }

  if (snapshot.activeWorkspaceRuns.length > 0) {
    const runLines = snapshot.activeWorkspaceRuns
      .map((r) => {
        const parts = [`- ${r.runId} [${r.status}] workspace:${r.workspaceId}`];
        if (r.currentPhase) parts.push(`phase:${r.currentPhase}`);
        if (r.currentStep) parts.push(`step:${r.currentStep}`);
        if (r.waitingFor.kind !== 'none') {
          parts.push(`waiting:${r.waitingFor.kind}`);
          if (r.waitingFor.prompt) parts.push(`"${r.waitingFor.prompt}"`);
        }
        if (r.recovery.recoverable) parts.push('(recoverable)');
        if (r.recovery.dirty) parts.push('(dirty)');
        return parts.join(' ');
      })
      .join('\n');
    sections.push(`\n### Active Workspace Runs\n${runLines}`);

    const recoverableCount = snapshot.activeWorkspaceRuns.filter(
      (r) => r.recovery.recoverable || r.recovery.dirty,
    ).length;
    if (recoverableCount > 0) {
      sections.push(`- Recoverable Runs: ${recoverableCount}`);
    }
  }

  if (snapshot.pendingUserInputRequestCount > 0) {
    sections.push(`- Pending User Input Requests: ${snapshot.pendingUserInputRequestCount}`);
  }
  if (snapshot.activeBridgeJobCount > 0) {
    sections.push(`- Active Bridge Jobs: ${snapshot.activeBridgeJobCount}`);
  }

  return sections.join('\n');
}
