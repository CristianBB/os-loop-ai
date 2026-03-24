import type { SkillHostTools, ToolDefinition, UUIDv7, IsoDateString, RuntimeEventType, RuntimeEventOf } from '@/types';
import type { ToolRegistry } from '@/lib/tools/tool-registry';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';

export interface HostToolsDeps {
  toolRegistry: ToolRegistry;
  eventBus: RuntimeEventBus;
  skillId: UUIDv7;
  skillName: string;
  runId: UUIDv7;
  executionId: UUIDv7;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
  onToolCall: () => void;
}

function makeEvent<T extends RuntimeEventType>(
  deps: HostToolsDeps,
  type: T,
  payload: RuntimeEventOf<T>['payload'],
): RuntimeEventOf<T> {
  return {
    eventId: deps.idGen(),
    runId: deps.runId,
    timestamp: deps.tsGen(),
    type,
    payload,
  } as RuntimeEventOf<T>;
}

export function createHostTools(deps: HostToolsDeps): SkillHostTools {
  return {
    registerTool(
      definition: ToolDefinition,
      handler: (args: Record<string, unknown>) => Promise<unknown>,
    ): void {
      const namespacedName = `skill:${deps.skillName}:${definition.name}`;

      deps.toolRegistry.register({
        manifest: {
          id: deps.idGen(),
          name: namespacedName,
          description: definition.description,
          version: '1.0.0',
          inputSchema: definition.inputSchema,
          outputSchema: {},
          permissions: [],
          requiredBindings: [],
          networkRequirements: [],
        },
        execute: async (args: Record<string, unknown>) => handler(args),
      });

      deps.eventBus.emit(
        makeEvent(deps, 'skill.tool.registered', {
          skillId: deps.skillId,
          toolName: namespacedName,
        }),
      );
    },

    async callTool(name: string, args: Record<string, unknown>): Promise<unknown> {
      // Try namespaced name first, then bare name
      let registration = deps.toolRegistry.resolveByName(`skill:${deps.skillName}:${name}`);
      if (!registration) {
        registration = deps.toolRegistry.resolveByName(name);
      }
      if (!registration) {
        registration = deps.toolRegistry.resolve(name);
      }
      if (!registration) {
        throw new Error(`Tool "${name}" not found in registry`);
      }

      deps.onToolCall();
      return registration.handler.execute(args, {
        runId: deps.runId,
        executionId: deps.executionId,
        policySet: null,
      });
    },
  };
}
