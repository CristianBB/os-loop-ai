import type { ToolManifest, UUIDv7, FileSystemCapabilityProvider } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';

export interface FilesystemReadFileDeps {
  provider: FileSystemCapabilityProvider;
  skillId: UUIDv7;
}

export const FILESYSTEM_READ_FILE_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-000000000303' as UUIDv7,
  name: 'filesystem_read_file',
  description:
    'Read the contents of a previously opened file. Requires a handle ID obtained from filesystem_open_file.',
  version: '1.0.0',
  inputSchema: {
    type: 'object',
    properties: {
      handleId: {
        type: 'string',
        description: 'The handle ID of the file to read, obtained from filesystem_open_file',
      },
    },
    required: ['handleId'],
    additionalProperties: false,
  },
  outputSchema: {
    type: 'object',
    properties: {
      content: { type: 'string' },
      name: { type: 'string' },
    },
    required: ['content', 'name'],
  },
  permissions: [{ type: 'storage' as const, scope: 'filesystem', description: 'Read file contents' }],
  requiredBindings: [],
  networkRequirements: [],
};

export function createFilesystemReadFileHandler(deps: FilesystemReadFileDeps): ToolHandler {
  return {
    manifest: FILESYSTEM_READ_FILE_MANIFEST,
    async execute(args: Record<string, unknown>, _context: ToolExecutionContext): Promise<unknown> {
      const handleId = args.handleId as UUIDv7;
      return deps.provider.readFile(handleId, deps.skillId);
    },
  };
}
