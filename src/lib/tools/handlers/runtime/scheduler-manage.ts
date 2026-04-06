import type {
  ToolManifest,
  UUIDv7,
  ScheduledTask,
  ScheduleDefinition,
  MissedRunPolicy,
  RetryPolicy,
  ScheduledTaskExecutionMode,
  SystemToolScope,
} from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';

export interface SchedulerManageDeps {
  createTask: (input: {
    name: string;
    description: string;
    schedule: ScheduleDefinition;
    missedRunPolicy: MissedRunPolicy;
    retryPolicy: RetryPolicy | null;
    executionMode?: ScheduledTaskExecutionMode;
    systemToolScope?: SystemToolScope | null;
  }) => Promise<UUIDv7>;
  updateTask: (
    id: UUIDv7,
    patch: {
      name?: string;
      description?: string;
      schedule?: ScheduleDefinition;
      missedRunPolicy?: MissedRunPolicy;
      retryPolicy?: RetryPolicy | null;
      enabled?: boolean;
      systemToolScope?: SystemToolScope | null;
    },
  ) => Promise<void>;
  deleteTask: (id: UUIDv7) => Promise<void>;
  listTasks: () => Promise<ScheduledTask[]>;
  getTask: (id: UUIDv7) => Promise<ScheduledTask | undefined>;
}

export const SCHEDULER_MANAGE_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-003000000001' as UUIDv7,
  name: 'scheduler_manage',
  description:
    'Manage scheduled tasks. Actions: create (set up a new recurring or one-time task), update (modify an existing task), delete (remove a task), list (get all tasks), get (retrieve a single task by ID).',
  version: '1.0.0',
  inputSchema: {
    type: 'object',
    properties: {
      action: {
        type: 'string',
        enum: ['create', 'update', 'delete', 'list', 'get'],
        description: 'The action to perform',
      },
      taskId: {
        type: 'string',
        description: 'Task ID (required for update, delete, get)',
      },
      name: {
        type: 'string',
        description: 'Task name (required for create, optional for update)',
      },
      description: {
        type: 'string',
        description: 'Task description / agent objective (required for create, optional for update)',
      },
      schedule: {
        type: 'object',
        description: 'Schedule definition (required for create, optional for update)',
        properties: {
          type: { type: 'string', enum: ['interval', 'cron', 'once'] },
          intervalMs: { type: ['number', 'null'] },
          cronExpression: { type: ['string', 'null'] },
          scheduledAt: { type: ['string', 'null'] },
        },
        required: ['type', 'intervalMs', 'cronExpression', 'scheduledAt'],
      },
      missedRunPolicy: {
        type: 'string',
        enum: ['catch_up', 'replay', 'skip'],
        description: 'Policy for missed runs (required for create, optional for update)',
      },
      retryPolicy: {
        type: ['object', 'null'],
        description: 'Retry policy (optional)',
        properties: {
          maxRetries: { type: 'number' },
          backoffType: { type: 'string', enum: ['fixed', 'exponential'] },
          baseDelayMs: { type: 'number' },
          maxDelayMs: { type: 'number' },
        },
      },
      enabled: {
        type: 'boolean',
        description: 'Enable/disable task (optional for update)',
      },
      executionMode: {
        type: 'string',
        enum: ['local', 'local_extension'],
        description: 'Execution mode (optional, defaults to local)',
      },
      systemToolScope: {
        type: ['object', 'null'],
        description: 'Declares whether this task uses privileged system tool operations. When set, task creation/update requires approval.',
        properties: {
          usesSystemTools: { type: 'boolean' },
          allowedSystemOperations: {
            type: 'object',
            properties: {
              installTools: { type: 'boolean' },
              executeCommands: { type: 'boolean' },
            },
            required: ['installTools', 'executeCommands'],
          },
          allowedInstallSources: {
            type: 'object',
            description: 'Controls whether recipe-based and/or custom installs are permitted for this task',
            properties: {
              recipe: { type: 'boolean' },
              custom: { type: 'boolean' },
            },
            required: ['recipe', 'custom'],
          },
        },
        required: ['usesSystemTools', 'allowedSystemOperations'],
      },
    },
    required: ['action'],
    additionalProperties: false,
  },
  outputSchema: {
    type: 'object',
    properties: {
      success: { type: 'boolean' },
      taskId: { type: 'string' },
      task: { type: 'object' },
      tasks: { type: 'array' },
      error: { type: 'string' },
    },
    required: ['success'],
  },
  permissions: [],
  requiredBindings: [],
  networkRequirements: [],
};

export function createSchedulerManageHandler(deps: SchedulerManageDeps): ToolHandler {
  return {
    manifest: SCHEDULER_MANAGE_MANIFEST,
    async execute(args: Record<string, unknown>, _context: ToolExecutionContext): Promise<unknown> {
      const action = args.action as string;

      switch (action) {
        case 'create': {
          const name = args.name as string | undefined;
          const description = args.description as string | undefined;
          const schedule = args.schedule as ScheduleDefinition | undefined;
          const missedRunPolicy = args.missedRunPolicy as MissedRunPolicy | undefined;

          if (!name || !description || !schedule || !missedRunPolicy) {
            return { success: false, error: 'create requires name, description, schedule, and missedRunPolicy' };
          }

          const retryPolicy = (args.retryPolicy as RetryPolicy | null) ?? null;
          const executionMode = args.executionMode as ScheduledTaskExecutionMode | undefined;
          const systemToolScope = (args.systemToolScope as SystemToolScope | null) ?? null;

          const taskId = await deps.createTask({
            name,
            description,
            schedule,
            missedRunPolicy,
            retryPolicy,
            executionMode,
            systemToolScope,
          });

          return { success: true, taskId };
        }

        case 'update': {
          const taskId = args.taskId as string | undefined;
          if (!taskId) {
            return { success: false, error: 'update requires taskId' };
          }

          const patch: Record<string, unknown> = {};
          if (args.name !== undefined) patch.name = args.name;
          if (args.description !== undefined) patch.description = args.description;
          if (args.schedule !== undefined) patch.schedule = args.schedule;
          if (args.missedRunPolicy !== undefined) patch.missedRunPolicy = args.missedRunPolicy;
          if (args.retryPolicy !== undefined) patch.retryPolicy = args.retryPolicy;
          if (args.enabled !== undefined) patch.enabled = args.enabled;
          if (args.systemToolScope !== undefined) patch.systemToolScope = args.systemToolScope;

          await deps.updateTask(taskId as UUIDv7, patch);
          return { success: true };
        }

        case 'delete': {
          const taskId = args.taskId as string | undefined;
          if (!taskId) {
            return { success: false, error: 'delete requires taskId' };
          }

          await deps.deleteTask(taskId as UUIDv7);
          return { success: true };
        }

        case 'list': {
          const tasks = await deps.listTasks();
          return { success: true, tasks };
        }

        case 'get': {
          const taskId = args.taskId as string | undefined;
          if (!taskId) {
            return { success: false, error: 'get requires taskId' };
          }

          const task = await deps.getTask(taskId as UUIDv7);
          if (!task) {
            return { success: false, error: `Task not found: ${taskId}` };
          }
          return { success: true, task };
        }

        default:
          return { success: false, error: `Unknown action: ${action}` };
      }
    },
  };
}
