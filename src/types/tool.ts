import type { UUIDv7 } from './common';

export type PermissionType = 'network' | 'storage' | 'vault' | 'conversation';
export type ToolExecutionStatus = 'completed' | 'failed';

export interface PermissionRequirement {
  type: PermissionType;
  scope: string;
  description: string;
}

export interface NetworkRequirement {
  urlPattern: string;
  methods: string[];
  description: string;
}

export interface CredentialRequirement {
  name: string;
  scope: string;
  description: string;
  required: boolean;
}

export interface ToolManifest {
  readonly id: UUIDv7;
  name: string;
  description: string;
  version: string;
  inputSchema: Record<string, unknown>;
  outputSchema: Record<string, unknown>;
  permissions: PermissionRequirement[];
  requiredBindings: CredentialRequirement[];
  networkRequirements: NetworkRequirement[];
}

export interface ToolExecutionRequest {
  readonly executionId: UUIDv7;
  readonly runId: UUIDv7;
  toolId: string;
  args: Record<string, unknown>;
}

export interface ToolExecutionResult {
  readonly executionId: UUIDv7;
  toolId: string;
  status: ToolExecutionStatus;
  result: unknown;
  error: string | null;
  duration: number;
}
