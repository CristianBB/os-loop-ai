import type { ToolManifest, UUIDv7 } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';
import type { BridgeSystemInstallRequest, BridgeSystemInstallResponse } from '@/lib/bridge/contracts';

export interface SystemInstallToolDeps {
  installSystemTool: (req: BridgeSystemInstallRequest) => Promise<BridgeSystemInstallResponse>;
  isBridgeCapable: () => boolean;
}

export const SYSTEM_INSTALL_TOOL_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-000000000503' as UUIDv7,
  name: 'system_install_tool',
  description:
    'Install a system tool on the host machine via the OS Loop Bridge. Requires specifying the install method (package manager or shell command). Returns a run ID to track progress.',
  version: '1.0.0',
  inputSchema: {
    type: 'object',
    properties: {
      toolId: { type: 'string', description: 'Unique identifier for the tool' },
      displayName: { type: 'string', description: 'Human-readable name' },
      installMethod: {
        type: 'object',
        properties: {
          kind: { type: 'string', enum: ['package_manager', 'shell_command'] },
          packageManager: { type: 'string', nullable: true },
          command: { type: 'string' },
        },
        required: ['kind', 'command'],
      },
      requestedVersion: { type: 'string', nullable: true },
      reason: { type: 'string', description: 'Why this tool needs to be installed' },
      requestId: { type: 'string', description: 'Unique request correlation ID' },
      installSource: {
        type: 'string',
        enum: ['recipe', 'custom'],
        description: 'Whether this install originates from a curated recipe or a custom proposal',
      },
    },
    required: ['toolId', 'displayName', 'installMethod', 'reason', 'requestId', 'installSource'],
    additionalProperties: false,
  },
  outputSchema: {
    type: 'object',
    properties: {
      accepted: { type: 'boolean' },
      runId: { type: 'string' },
      error: { type: 'string' },
    },
  },
  permissions: [],
  requiredBindings: [],
  networkRequirements: [],
};

export function createSystemInstallToolHandler(deps: SystemInstallToolDeps): ToolHandler {
  return {
    manifest: SYSTEM_INSTALL_TOOL_MANIFEST,
    async execute(args: Record<string, unknown>, _context: ToolExecutionContext): Promise<unknown> {
      if (!deps.isBridgeCapable()) {
        return { error: 'Bridge with system_tools capability required' };
      }
      const { installSource: _installSource, ...bridgeFields } = args as Record<string, unknown>;
      const req = bridgeFields as unknown as BridgeSystemInstallRequest;
      const response = await deps.installSystemTool(req);
      return { accepted: response.accepted, runId: response.runId };
    },
  };
}
