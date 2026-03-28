/**
 * System info and system tools bridge contracts.
 *
 * These capabilities are only available when the bridge is active.
 */

import type { BridgePlatform } from './protocol';

// --- Shared enums ---

export type BridgePackageManagerName =
  | 'brew'
  | 'winget'
  | 'choco'
  | 'apt'
  | 'dnf'
  | 'pacman'
  | 'npm'
  | 'pipx'
  | 'cargo';

export type BridgeSystemToolStatus = 'installed' | 'not_installed' | 'unknown';
export type BridgeSystemToolSource = 'path' | 'package_manager' | 'manual' | 'unknown';
export type BridgeCommandRunKind = 'install' | 'command';
export type BridgeCommandRunStatus = 'running' | 'completed' | 'failed' | 'terminated';
export type BridgeInstallMethodKind = 'package_manager' | 'shell_command';

// --- GET /api/v1/system/info ---

export interface BridgeSystemOsBlock {
  readonly platform: BridgePlatform;
  readonly arch: string;
  readonly version: string;
}

export interface BridgeSystemShellBlock {
  readonly defaultShell: string | null;
}

export interface BridgeSystemPackageManagerEntry {
  readonly name: BridgePackageManagerName;
  readonly available: boolean;
  readonly path: string | null;
}

export interface BridgeSystemInfoResponse {
  readonly os: BridgeSystemOsBlock;
  readonly shell: BridgeSystemShellBlock;
  readonly packageManagers: readonly BridgeSystemPackageManagerEntry[];
}

// --- GET /api/v1/system/tools ---

export interface BridgeSystemToolEntry {
  readonly id: string;
  readonly displayName: string;
  readonly status: BridgeSystemToolStatus;
  readonly version: string | null;
  readonly path: string | null;
  readonly source: BridgeSystemToolSource;
}

export interface BridgeSystemToolListResponse {
  readonly tools: readonly BridgeSystemToolEntry[];
}

// --- POST /api/v1/system/tools/locate ---

export interface BridgeSystemLocateRequest {
  readonly toolNames: readonly string[];
}

export interface BridgeSystemLocateResponse {
  readonly tools: readonly BridgeSystemToolEntry[];
}

// --- Request context (provenance) ---

export type BridgeRequestContextSource = 'agent_runtime' | 'skill' | 'periodic_task';

export interface BridgeRequestContext {
  readonly source: BridgeRequestContextSource;
  readonly skillId: string | null;
  readonly taskId: string | null;
  readonly runId: string | null;
}

// --- POST /api/v1/system/tools/install ---

export interface BridgeSystemInstallMethod {
  readonly kind: BridgeInstallMethodKind;
  readonly packageManager: BridgePackageManagerName | null;
  readonly command: string;
}

export interface BridgeSystemInstallRequest {
  readonly toolId: string;
  readonly displayName: string;
  readonly installMethod: BridgeSystemInstallMethod;
  readonly requestedVersion: string | null;
  readonly reason: string;
  readonly requestId: string;
  readonly verifyCommand?: { readonly command: string; readonly args: readonly string[] };
  readonly timeoutMs?: number;
  readonly context?: BridgeRequestContext;
}

export interface BridgeInstallDecision {
  readonly source: string;
  readonly message: string;
}

export interface BridgeInstallRejectionReason {
  readonly code: 'rejected_by_user' | 'bridge_policy_denied' | 'invalid_request';
  readonly message: string;
}

export interface BridgeSystemInstallAccepted {
  readonly accepted: true;
  readonly runId: string;
  readonly decision: BridgeInstallDecision;
}

export interface BridgeSystemInstallRejected {
  readonly accepted: false;
  readonly reason: BridgeInstallRejectionReason;
}

export type BridgeSystemInstallResponse =
  | BridgeSystemInstallAccepted
  | BridgeSystemInstallRejected;

// --- POST /api/v1/system/commands/execute ---

export interface BridgeSystemExecuteRequest {
  readonly command: string;
  readonly args: readonly string[];
  readonly commandTemplate?: string;
  readonly argsTemplate?: readonly string[];
  readonly workingDirectory: string | null;
  readonly workingDirectoryTemplate?: string | null;
  readonly env: Readonly<Record<string, string>>;
  readonly envTemplate?: Readonly<Record<string, string>>;
  readonly reason: string;
  readonly requestId: string;
  readonly timeoutMs: number;
  readonly context?: BridgeRequestContext;
}

export interface BridgeCommandDecision {
  readonly source: string;
  readonly message: string;
}

export type BridgeCommandRejectionCode =
  | 'rejected_by_user'
  | 'bridge_policy_denied'
  | 'invalid_request';

export interface BridgeCommandRejectionReason {
  readonly code: BridgeCommandRejectionCode;
  readonly message: string;
}

export interface BridgeSystemExecuteAccepted {
  readonly accepted: true;
  readonly runId: string;
  readonly decision: BridgeCommandDecision;
}

export interface BridgeSystemExecuteRejected {
  readonly accepted: false;
  readonly reason: BridgeCommandRejectionReason;
}

export type BridgeSystemExecuteResponse =
  | BridgeSystemExecuteAccepted
  | BridgeSystemExecuteRejected;

// --- GET /api/v1/system/permissions/commands ---

export interface BridgeWhitelistContextScope {
  readonly source: string;
  readonly skillId: string | null;
}

export interface BridgeWhitelistRule {
  readonly ruleId: string;
  readonly commandTemplate: string;
  readonly argsTemplate: readonly string[];
  readonly workingDirectoryTemplate: string | null;
  readonly createdAt: string;
  readonly lastUsedAt: string | null;
  readonly createdBy: string;
  readonly contextScope: BridgeWhitelistContextScope;
}

export interface BridgeCommandPermissionListResponse {
  readonly rules: readonly BridgeWhitelistRule[];
}

// --- GET /api/v1/bridge/runtime ---

export interface BridgeRuntimeResponse {
  readonly trayModeEnabled: boolean;
  readonly listeningPort: number;
  readonly defaultTimeoutMs: number;
  readonly commandWhitelistCount: number;
}

// --- GET /api/v1/system/commands/runs ---

export interface BridgeCommandRunSummaryBlock {
  readonly command: string;
  readonly toolId: string | null;
}

export interface BridgeCommandRunSummary {
  readonly runId: string;
  readonly kind: BridgeCommandRunKind;
  readonly status: BridgeCommandRunStatus;
  readonly startedAt: string;
  readonly finishedAt: string | null;
  readonly requestId: string;
  readonly summary: BridgeCommandRunSummaryBlock;
}

export interface BridgeCommandRunListResponse {
  readonly runs: readonly BridgeCommandRunSummary[];
}

// --- GET /api/v1/system/commands/runs/:runId ---

export interface BridgeCommandRunCommandBlock {
  readonly command: string;
  readonly args: readonly string[];
}

export interface BridgeCommandRunDetail {
  readonly runId: string;
  readonly kind: BridgeCommandRunKind;
  readonly status: BridgeCommandRunStatus;
  readonly startedAt: string;
  readonly finishedAt: string | null;
  readonly requestId: string;
  readonly command: BridgeCommandRunCommandBlock;
  readonly exitCode: number | null;
  readonly stdout: string;
  readonly stderr: string;
  readonly toolId: string | null;
}

// --- POST /api/v1/system/commands/runs/:runId/terminate ---

export interface BridgeCommandTerminateResponse {
  readonly terminated: true;
}

// --- Tool install recipes ---

export type BridgeRecipeVersionStrategy = 'latest' | 'exact_optional' | 'exact_required';

export interface BridgeRecipeInstallMethod {
  readonly kind: BridgeInstallMethodKind;
  readonly packageManager: BridgePackageManagerName | null;
  readonly commandTemplate: string;
  readonly versionStrategy: BridgeRecipeVersionStrategy;
}

export interface BridgeRecipeVerify {
  readonly command: string;
  readonly args: readonly string[];
}

export interface BridgeToolRecipe {
  readonly toolId: string;
  readonly displayName: string;
  readonly supportedPlatforms: readonly BridgePlatform[];
  readonly supportedArchitectures: readonly string[];
  readonly installMethods: readonly BridgeRecipeInstallMethod[];
  readonly verify: BridgeRecipeVerify;
}

// --- GET /api/v1/system/tools/recipes ---

export interface BridgeToolRecipeListResponse {
  readonly recipes: readonly BridgeToolRecipe[];
}

// --- POST /api/v1/system/tools/recipes/resolve ---

export interface BridgeToolRecipeResolveRequest {
  readonly toolId: string;
  readonly platform: BridgePlatform;
  readonly architecture: string;
  readonly availablePackageManagers: readonly BridgePackageManagerName[];
  readonly requestedVersion: string | null;
}

export interface BridgeResolvedRecipeInstallMethod {
  readonly kind: BridgeInstallMethodKind;
  readonly packageManager: BridgePackageManagerName | null;
  readonly command: string;
}

export interface BridgeToolRecipeResolveSuccess {
  readonly resolved: true;
  readonly recipe: {
    readonly toolId: string;
    readonly displayName: string;
    readonly installMethod: BridgeResolvedRecipeInstallMethod;
    readonly requestedVersion: string | null;
    readonly verify: BridgeRecipeVerify;
  };
}

export type BridgeToolRecipeResolveFailureCode =
  | 'tool_not_found'
  | 'platform_not_supported'
  | 'architecture_not_supported'
  | 'no_compatible_install_method';

export interface BridgeToolRecipeResolveFailure {
  readonly resolved: false;
  readonly reason: {
    readonly code: BridgeToolRecipeResolveFailureCode;
    readonly message: string;
  };
}

export type BridgeToolRecipeResolveResponse =
  | BridgeToolRecipeResolveSuccess
  | BridgeToolRecipeResolveFailure;

// --- Tool install strategy ---

export type ToolInstallStrategy =
  | 'recipe_required'
  | 'prefer_recipe_fallback_custom'
  | 'custom_only';
