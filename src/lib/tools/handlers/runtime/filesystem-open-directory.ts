import type { ToolManifest, UUIDv7, FileSystemCapabilityProvider } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';

export interface FilesystemOpenDirectoryDeps {
  provider: FileSystemCapabilityProvider;
  skillId: UUIDv7;
}

export const FILESYSTEM_OPEN_DIRECTORY_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-000000000302' as UUIDv7,
  name: 'filesystem_open_directory',
  description:
    'Open a directory picker dialog for the user to select a directory. Returns a handle ID for directory access.',
  version: '1.0.0',
  inputSchema: {
    type: 'object',
    properties: {},
    additionalProperties: false,
  },
  outputSchema: {
    type: 'object',
    properties: {
      handleId: { type: 'string' },
      name: { type: 'string' },
    },
    required: ['handleId', 'name'],
  },
  permissions: [{ type: 'storage' as const, scope: 'filesystem', description: 'Open directory picker' }],
  requiredBindings: [],
  networkRequirements: [],
};

export function createFilesystemOpenDirectoryHandler(deps: FilesystemOpenDirectoryDeps): ToolHandler {
  return {
    manifest: FILESYSTEM_OPEN_DIRECTORY_MANIFEST,
    async execute(_args: Record<string, unknown>, _context: ToolExecutionContext): Promise<unknown> {
      return deps.provider.openDirectory(deps.skillId);
    },
  };
}
