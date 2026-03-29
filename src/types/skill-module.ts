import type { IsoDateString, UUIDv7 } from './common';
import type { ToolDefinition } from './providers';

// --- Host capabilities injected into sandbox ---

export interface SkillLlmRequest {
  purposeId: string;
  systemPrompt: string;
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  temperature?: number;
  maxTokens?: number;
}

export interface SkillLlmResponse {
  text: string;
  tokensUsed: { prompt: number; completion: number };
}

export interface SkillHostLlm {
  complete(request: SkillLlmRequest): Promise<SkillLlmResponse>;
}

export interface SkillHostVault {
  resolveBinding(bindingName: string): Promise<string>;
}

export interface SkillHostNetwork {
  fetch(url: string, init?: RequestInit): Promise<Response>;
}

export interface SkillHostStorage {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  delete(key: string): Promise<void>;
  list(): Promise<string[]>;
}

export interface SkillHostEvents {
  emitProgress(progress: number, message: string): void;
  emitCustom(eventType: string, payload: Record<string, unknown>): void;
}

export interface SkillHostTools {
  registerTool(definition: ToolDefinition, handler: (args: Record<string, unknown>) => Promise<unknown>): void;
  callTool(name: string, args: Record<string, unknown>): Promise<unknown>;
}

export interface SkillOAuthTokenResult {
  accessToken: string;
  refreshToken?: string;
  expiresAt: IsoDateString;
}

export type OAuthAuthStatus =
  | { status: 'valid'; accessToken: string; expiresAt: IsoDateString }
  | { status: 'expired_refreshable'; providerId: string }
  | { status: 'expired'; providerId: string }
  | { status: 'none'; providerId: string };

export interface SkillHostOAuth {
  authorize(providerId: string): Promise<SkillOAuthTokenResult>;
  getToken(providerId: string): Promise<string>;
  refresh(providerId: string): Promise<SkillOAuthTokenResult>;
  authStatus(providerId: string): Promise<OAuthAuthStatus>;
}

export interface SkillWasmInstance {
  call(exportName: string, ...args: unknown[]): unknown;
  memory: WebAssembly.Memory;
}

export interface SkillHostWasm {
  instantiate(moduleId: string): Promise<SkillWasmInstance>;
}

export interface SkillHostLog {
  debug(message: string, data?: Record<string, unknown>): void;
  info(message: string, data?: Record<string, unknown>): void;
  warn(message: string, data?: Record<string, unknown>): void;
  error(message: string, data?: Record<string, unknown>): void;
}

export interface SkillHostFilesystem {
  openFile(): Promise<{ handleId: string; name: string }>;
  openDirectory(): Promise<{ handleId: string; name: string }>;
  readFile(handleId: string): Promise<{ content: string; name: string }>;
  writeFile(handleId: string, data: string): Promise<{ bytesWritten: number; name: string }>;
  listHandles(): Promise<Array<{ id: string; kind: 'file' | 'directory'; name: string }>>;
}

/** Host workspace API — present when an active workspace is bound to the execution. */
export interface SkillHostWorkspace {
  getState(): Promise<Record<string, unknown>>;
  setState(state: Record<string, unknown>): Promise<void>;
  createArtifact(artifact: {
    type: string;
    title: string;
    content: Record<string, unknown>;
    parentArtifactId?: string;
    createdByRole?: string;
  }): Promise<{ id: string }>;
  updateArtifact(artifactId: string, params: {
    title?: string;
    status?: string;
    content?: Record<string, unknown>;
  }): Promise<void>;
  listArtifacts(): Promise<Array<{
    id: string;
    type: string;
    title: string;
    status: string;
    version: number;
  }>>;
  setPhase(phase: string): Promise<void>;
  setRole(role: string): Promise<void>;
  attachApprovalRef(approvalId: string, kind: string): Promise<void>;
}

/** Run lifecycle API — present in flow and agentic skill executions. */
export interface SkillHostRun {
  /** Pause the current run. The module should return/yield after calling this. */
  pause(reason: string): Promise<void>;
  /** Request user input. Returns the user's response when answered. */
  requestInput(opts: { title: string; message: string; inputSchema: Record<string, unknown> }): Promise<Record<string, unknown>>;
  /** Create a checkpoint of the current workspace + run state. */
  checkpoint(): Promise<void>;
  /** Report a step in a flow/agentic execution. For agentic skills, this increments the step counter. */
  reportStep(label: string, role?: string): void;
  /** Get the current agentic step count (0 for flow skills). */
  getStepCount(): number;
  /** Get the step budget (null = unlimited). */
  getStepBudget(): number | null;
}

/** Complete host API surface injected into every skill module */
export interface SkillHostCapabilities {
  llm: SkillHostLlm;
  vault: SkillHostVault;
  network: SkillHostNetwork;
  storage: SkillHostStorage;
  events: SkillHostEvents;
  tools: SkillHostTools;
  oauth: SkillHostOAuth;
  wasm: SkillHostWasm;
  log: SkillHostLog;
  filesystem?: SkillHostFilesystem;
  workspace?: SkillHostWorkspace;
  /** Run lifecycle API — present for flow and agentic skill executions. */
  run?: SkillHostRun;
  skillId: UUIDv7;
  executionId: UUIDv7;
  runId: UUIDv7;
}

// --- What a skill module must export ---

export interface SkillModuleExports {
  execute(args: Record<string, unknown>, host: SkillHostCapabilities): Promise<unknown>;
  onInstall?(host: SkillHostCapabilities): Promise<void>;
  onUninstall?(host: SkillHostCapabilities): Promise<void>;
  onEnable?(host: SkillHostCapabilities): Promise<void>;
  onDisable?(host: SkillHostCapabilities): Promise<void>;
  onConfigure?(config: Record<string, unknown>, host: SkillHostCapabilities): Promise<void>;
  onUpgrade?(fromVersion: string, host: SkillHostCapabilities): Promise<void>;
  [handlerName: string]: unknown;
}

// --- Execution result ---

export interface SkillModuleExecutionResult {
  readonly executionId: UUIDv7;
  readonly skillId: UUIDv7;
  status: 'completed' | 'failed' | 'timeout' | 'paused' | 'waiting_input' | 'budget_exceeded';
  result: unknown;
  error: string | null;
  totalDuration: number;
  llmCallCount: number;
  toolCallCount: number;
}
