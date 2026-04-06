import type { ToolManifest, UUIDv7 } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';
import type { BridgePlatform } from '@/lib/bridge/contracts';

export interface BridgeGetDownloadLinkDeps {
  getDownloadUrl: () => string | null;
  getPlatform: () => BridgePlatform | null;
}

export const BRIDGE_GET_DOWNLOAD_LINK_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-007000000004' as UUIDv7,
  name: 'bridge_get_download_link',
  description:
    'Get the download link for the OS Loop bridge desktop companion app for the current platform.',
  version: '1.0.0',
  inputSchema: {
    type: 'object',
    properties: {},
    required: [],
    additionalProperties: false,
  },
  outputSchema: {
    type: 'object',
    properties: {
      url: { type: 'string' },
      platform: { type: 'string' },
    },
    required: ['url', 'platform'],
  },
  permissions: [],
  requiredBindings: [],
  networkRequirements: [],
};

export function createBridgeGetDownloadLinkHandler(deps: BridgeGetDownloadLinkDeps): ToolHandler {
  return {
    manifest: BRIDGE_GET_DOWNLOAD_LINK_MANIFEST,
    async execute(_args: Record<string, unknown>, _context: ToolExecutionContext): Promise<unknown> {
      return {
        url: deps.getDownloadUrl(),
        platform: deps.getPlatform(),
      };
    },
  };
}
