import type { ToolManifest, UUIDv7, FileSystemCapabilityProvider } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';

export interface FilesystemOpenFileDeps {
  provider: FileSystemCapabilityProvider;
  skillId: UUIDv7;
}

export const FILESYSTEM_OPEN_FILE_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-005000000001' as UUIDv7,
  name: 'filesystem_open_file',
  description:
    'Open a file picker dialog for the user to select a file. Returns a handle ID that can be used with filesystem_read_file and filesystem_write_file. Must be called before reading or writing a file.',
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
  permissions: [{ type: 'storage' as const, scope: 'filesystem', description: 'Open file picker' }],
  requiredBindings: [],
  networkRequirements: [],
};

export function createFilesystemOpenFileHandler(deps: FilesystemOpenFileDeps): ToolHandler {
  return {
    manifest: FILESYSTEM_OPEN_FILE_MANIFEST,
    async execute(_args: Record<string, unknown>, _context: ToolExecutionContext): Promise<unknown> {
      return deps.provider.openFile(deps.skillId);
    },
  };
}
