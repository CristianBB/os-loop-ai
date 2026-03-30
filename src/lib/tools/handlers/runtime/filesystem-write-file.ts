import type { ToolManifest, UUIDv7, FileSystemCapabilityProvider } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';

export interface FilesystemWriteFileDeps {
  provider: FileSystemCapabilityProvider;
  skillId: UUIDv7;
}

export const FILESYSTEM_WRITE_FILE_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-000000000304' as UUIDv7,
  name: 'filesystem_write_file',
  description:
    'Write data to a previously opened file. Requires a handle ID obtained from filesystem_open_file.',
  version: '1.0.0',
  inputSchema: {
    type: 'object',
    properties: {
      handleId: {
        type: 'string',
        description: 'The handle ID of the file to write, obtained from filesystem_open_file',
      },
      data: {
        type: 'string',
        description: 'The content to write to the file',
      },
    },
    required: ['handleId', 'data'],
    additionalProperties: false,
  },
  outputSchema: {
    type: 'object',
    properties: {
      bytesWritten: { type: 'number' },
      name: { type: 'string' },
    },
    required: ['bytesWritten', 'name'],
  },
  permissions: [{ type: 'storage' as const, scope: 'filesystem', description: 'Write file contents' }],
  requiredBindings: [],
  networkRequirements: [],
};

export function createFilesystemWriteFileHandler(deps: FilesystemWriteFileDeps): ToolHandler {
  return {
    manifest: FILESYSTEM_WRITE_FILE_MANIFEST,
    async execute(args: Record<string, unknown>, _context: ToolExecutionContext): Promise<unknown> {
      const handleId = args.handleId as UUIDv7;
      const data = args.data as string;
      return deps.provider.writeFile(handleId, deps.skillId, data);
    },
  };
}
