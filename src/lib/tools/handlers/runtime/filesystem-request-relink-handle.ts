import type { ToolManifest, UUIDv7, IsoDateString } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';
import type { FilesystemHandleRepository } from '@/lib/db/repositories/interfaces';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';

export interface FilesystemRequestRelinkHandleDeps {
  handleRepo: FilesystemHandleRepository;
  eventBus: RuntimeEventBus;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
}

export const FILESYSTEM_REQUEST_RELINK_HANDLE_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-000000000403' as UUIDv7,
  name: 'filesystem_request_relink_handle',
  description:
    'Request relinking a filesystem handle whose permission has expired or been revoked. This triggers the UI to prompt the user to re-grant access.',
  version: '1.0.0',
  inputSchema: {
    type: 'object',
    properties: {
      handleId: {
        type: 'string',
        description: 'The ID of the handle to relink',
      },
      skillId: {
        type: 'string',
        description: 'The skill ID requesting the relink',
      },
    },
    required: ['handleId', 'skillId'],
    additionalProperties: false,
  },
  outputSchema: {
    type: 'object',
    properties: {
      requested: { type: 'boolean' },
      error: { type: 'string' },
    },
    required: ['requested'],
  },
  permissions: [],
  requiredBindings: [],
  networkRequirements: [],
};

export function createFilesystemRequestRelinkHandleHandler(
  deps: FilesystemRequestRelinkHandleDeps,
): ToolHandler {
  return {
    manifest: FILESYSTEM_REQUEST_RELINK_HANDLE_MANIFEST,
    async execute(args: Record<string, unknown>, context: ToolExecutionContext): Promise<unknown> {
      const handleId = args.handleId as string;
      const skillId = args.skillId as string;

      const record = await deps.handleRepo.get(handleId);
      if (!record) {
        return { requested: false, error: `Handle not found: ${handleId}` };
      }

      deps.eventBus.emit({
        eventId: deps.idGen(),
        runId: context.runId,
        timestamp: deps.tsGen(),
        type: 'filesystem.permission_required',
        payload: {
          handleId,
          handleName: record.name,
          skillId,
          mode: 'readwrite' as const,
        },
      });

      return { requested: true };
    },
  };
}
