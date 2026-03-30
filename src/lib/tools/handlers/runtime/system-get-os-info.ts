import type { ToolManifest, UUIDv7 } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';
import type { BridgeSystemInfoResponse } from '@/lib/bridge/contracts';

export interface SystemGetOsInfoDeps {
  getSystemInfo: () => Promise<BridgeSystemInfoResponse>;
  getBrowserOsInfo: () => { platform: string; userAgent: string };
  isBridgeCapable: () => boolean;
}

export const SYSTEM_GET_OS_INFO_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-000000000500' as UUIDv7,
  name: 'system_get_os_info',
  description:
    'Get operating system information. When the OS Loop Bridge is connected, returns full system info including platform, arch, version, shell, and package managers. Without the bridge, returns limited browser-derived info.',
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
      source: { type: 'string', enum: ['bridge', 'browser'] },
      os: { type: 'object' },
      shell: { type: 'object' },
      packageManagers: { type: 'array' },
    },
    required: ['source'],
  },
  permissions: [],
  requiredBindings: [],
  networkRequirements: [],
};

export function createSystemGetOsInfoHandler(deps: SystemGetOsInfoDeps): ToolHandler {
  return {
    manifest: SYSTEM_GET_OS_INFO_MANIFEST,
    async execute(_args: Record<string, unknown>, _context: ToolExecutionContext): Promise<unknown> {
      if (deps.isBridgeCapable()) {
        const info = await deps.getSystemInfo();
        return {
          source: 'bridge',
          os: info.os,
          shell: info.shell,
          packageManagers: [...info.packageManagers],
        };
      }

      const browser = deps.getBrowserOsInfo();
      let platform = 'unknown';
      const ua = browser.userAgent.toLowerCase();
      if (ua.includes('mac') || browser.platform.toLowerCase().includes('mac')) platform = 'macos';
      else if (ua.includes('win') || browser.platform.toLowerCase().includes('win')) platform = 'windows';
      else if (ua.includes('linux') || browser.platform.toLowerCase().includes('linux')) platform = 'linux';

      return {
        source: 'browser',
        os: {
          platform,
          arch: browser.platform,
          version: 'unknown (browser detection)',
        },
        shell: { defaultShell: null },
        packageManagers: [],
      };
    },
  };
}
