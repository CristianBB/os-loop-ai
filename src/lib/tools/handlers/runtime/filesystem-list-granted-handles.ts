import type { ToolManifest, UUIDv7, FilesystemHandleRecord } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';
import type { FilesystemHandleRepository } from '@/lib/db/repositories/interfaces';

export interface FilesystemListGrantedHandlesDeps {
  handleRepo: FilesystemHandleRepository;
}

export const FILESYSTEM_LIST_GRANTED_HANDLES_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-000000000402' as UUIDv7,
  name: 'filesystem_list_granted_handles',
  description:
    'List all filesystem handles that have been granted across all skills. Shows file and directory access grants with their ownership.',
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
      handles: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            kind: { type: 'string' },
            name: { type: 'string' },
            grantedToSkillIds: { type: 'array', items: { type: 'string' } },
          },
          required: ['id', 'kind', 'name', 'grantedToSkillIds'],
        },
      },
    },
    required: ['handles'],
  },
  permissions: [],
  requiredBindings: [],
  networkRequirements: [],
};

export function createFilesystemListGrantedHandlesHandler(
  deps: FilesystemListGrantedHandlesDeps,
): ToolHandler {
  return {
    manifest: FILESYSTEM_LIST_GRANTED_HANDLES_MANIFEST,
    async execute(_args: Record<string, unknown>, _context: ToolExecutionContext): Promise<unknown> {
      const all = await deps.handleRepo.getAll();
      return {
        handles: all.map((h: FilesystemHandleRecord) => ({
          id: h.id,
          kind: h.kind,
          name: h.name,
          grantedToSkillIds: h.grantedToSkillIds,
        })),
      };
    },
  };
}
