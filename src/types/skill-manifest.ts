// --- Browser permission model ---

export type BrowserPermissionKind =
  | 'clipboard-read'
  | 'clipboard-write'
  | 'notifications'
  | 'geolocation'
  | 'camera'
  | 'microphone'
  | 'storage-persistent';

export type SkillPermissionKind =
  | 'network'
  | 'storage'
  | 'vault'
  | 'conversation'
  | 'llm'
  | 'browser'
  | 'wasm'
  | 'filesystem';

export interface SkillPermission {
  kind: SkillPermissionKind;
  scope: string;
  description: string;
  browserPermissions?: BrowserPermissionKind[];
}

// --- Network access ---

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface SkillNetworkRule {
  urlPattern: string;
  methods: HttpMethod[];
  description: string;
}

// --- OAuth ---

export type OAuthGrantType = 'authorization_code' | 'client_credentials';

export type OAuthRedirectMode = 'popup' | 'same-window';
export type OAuthResponseMode = 'query' | 'fragment';
export type OAuthClientAuthMethod = 'client_secret_post' | 'client_secret_basic' | 'none';
export type OAuthSupportedEnvironment = 'browser-production' | 'browser-development';

export interface SkillOAuthDefinition {
  providerId: string;
  displayName: string;
  grantType: OAuthGrantType;
  authorizationUrl: string;
  tokenUrl: string;
  scopes: string[];
  pkceRequired: boolean;
  clientIdBinding: string;
  clientSecretBinding?: string;
  redirectPath: string;
  redirectMode?: OAuthRedirectMode;
  supportedEnvironments?: OAuthSupportedEnvironment[];
  responseMode?: OAuthResponseMode;
  clientAuthenticationMethod?: OAuthClientAuthMethod;
}

// --- LLM usage ---

export type LlmUsageKind = 'classification' | 'generation' | 'extraction' | 'summarization' | 'analysis' | 'structured-output' | 'custom';

export interface SkillLlmUsageDeclaration {
  purposeId: string;
  kind: LlmUsageKind;
  description: string;
  estimatedTokenBudget: number | null;
  modelPreference: string | null;
  temperatureHint: number | null;
}

// --- WASM ---

export type WasmSourceKind = 'inline_base64' | 'url' | 'build_from_source';

export interface SkillWasmDefinition {
  moduleId: string;
  sourceKind: WasmSourceKind;
  sourceUrl?: string;
  sourceLanguage?: 'rust' | 'c' | 'cpp' | 'assemblyscript';
  sourceRepository?: string;
  buildCommand?: string;
  exports: string[];
  memoryLimitMB: number;
  auditHash: string | null;
}

// --- UI view declarations ---

export type SkillViewKind = 'panel' | 'card' | 'dialog' | 'inline';

export interface SkillViewDeclaration {
  viewId: string;
  kind: SkillViewKind;
  entryComponent: string;
  description: string;
}

// --- Sandbox requirements ---

export type SandboxIsolation = 'strict' | 'standard';

export interface SkillSandboxRequirements {
  isolation: SandboxIsolation;
  maxExecutionMs: number;
  maxMemoryMB: number;
  allowedGlobals: string[];
  networkRules: SkillNetworkRule[];
}

// --- Lifecycle hooks ---

export type SkillLifecycleHook =
  | 'onInstall'
  | 'onUninstall'
  | 'onEnable'
  | 'onDisable'
  | 'onConfigure'
  | 'onUpgrade';

// --- Tool registration ---

export interface SkillToolDeclaration {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  outputSchema: Record<string, unknown>;
  handlerExport: string;
}

// --- Required binding ---

export interface SkillRequiredBinding {
  name: string;
  scope: string;
  description: string;
  required: boolean;
  oauthProviderId?: string;
}

// --- Platform & bridge requirement ---

import type { BridgePlatform } from '@/lib/bridge/contracts/protocol';

export type BridgeRequirement = 'never' | 'optional' | 'required';

export type SkillWorkspaceSupport = 'none' | 'optional' | 'required';

export type SkillExecutionMode = 'declarative' | 'flow' | 'agentic';

export interface SkillAgenticConfig {
  enabled: boolean;
  requiresWorkspace: boolean;
  supportsBackgroundExecution: boolean;
  supportsRoleBasedExecution: boolean;
  maxStepsPerRun: number | null;
  defaultStepBudget: number | null;
}

// --- The expanded manifest ---

export interface SkillRequiredMcpServer {
  name: string;
  description: string;
  urlPattern?: string;
}

export interface SkillRequiredMcpTool {
  serverName: string;
  toolName: string;
  description: string;
}

export interface SkillManifest {
  schemaVersion: '2.0';
  capabilities: string[];
  requiredBindings: SkillRequiredBinding[];
  permissions: SkillPermission[];
  inputSchema: Record<string, unknown>;
  outputSchema: Record<string, unknown>;
  compatibilityRequirements: string[];
  oauth: SkillOAuthDefinition[];
  llmUsage: SkillLlmUsageDeclaration[];
  wasm: SkillWasmDefinition[];
  views: SkillViewDeclaration[];
  tools: SkillToolDeclaration[];
  lifecycleHooks: SkillLifecycleHook[];
  sandbox: SkillSandboxRequirements;
  requiredMcpServers?: SkillRequiredMcpServer[];
  requiredMcpTools?: SkillRequiredMcpTool[];
  supportedPlatforms: BridgePlatform[];
  bridgeRequirement: BridgeRequirement;
  workspaceSupport: SkillWorkspaceSupport;
  workspaceSchemaVersion: string | null;
  longRunningSupport: 'none' | 'optional' | 'required';
  userInputSupport: boolean;
  artifactVersioningSupport: boolean;
  executionMode: SkillExecutionMode;
  agenticConfig: SkillAgenticConfig;
}
