import type { McpServerToolDefinition } from '../core/mcp-server-types';
import type { SkillRegistry } from '@/lib/skills/skill-registry';
import type {
  SkillExecutionDefinition,
  SkillExecutionResult,
  UUIDv7,
  IsoDateString,
} from '@/types';
import type { SkillExecutionDeps } from '@/lib/skills/skill-execution-service';

export interface RunSkillToolDeps {
  skillRegistry: SkillRegistry;
  executeSkill: (
    deps: SkillExecutionDeps,
    definition: SkillExecutionDefinition,
    moduleSource: string,
  ) => Promise<SkillExecutionResult>;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
}

const DEFAULT_TIMEOUT = 30000;

export function createRunSkillTool(deps: RunSkillToolDeps): McpServerToolDefinition {
  return {
    name: 'osloop.run_skill',
    description:
      'Execute an installed OS Loop AI skill by its instance UUID. Returns the execution result.',
    inputSchema: {
      type: 'object',
      properties: {
        skillId: {
          type: 'string',
          description: 'The UUID of the skill instance to execute (from osloop.list_skills output)',
        },
        args: {
          type: 'object',
          description: 'Arguments to pass to the skill',
          additionalProperties: true,
        },
        timeout: {
          type: 'number',
          description: 'Execution timeout in milliseconds (default: 30000)',
        },
      },
      required: ['skillId'],
      additionalProperties: false,
    },
    async handler(args) {
      const skillId = args.skillId as string;
      const skillArgs = (args.args as Record<string, unknown>) ?? {};
      const timeout = (args.timeout as number) ?? DEFAULT_TIMEOUT;

      const registration = deps.skillRegistry.resolve(skillId);
      if (!registration) {
        return {
          content: [{ type: 'text', text: `Skill "${skillId}" not found. Use the skill instance UUID, not a slug or name.` }],
          isError: true,
        };
      }

      const executionId = deps.idGen();
      const runId = deps.idGen();

      const definition: SkillExecutionDefinition = {
        skillId: registration.instance.id as UUIDv7,
        executionId,
        runId,
        args: skillArgs,
        timeout,
      };

      try {
        const result = await deps.executeSkill(
          {} as SkillExecutionDeps,
          definition,
          registration.version.moduleSource,
        );

        return {
          content: [{
            type: 'text',
            text: JSON.stringify({
              status: result.status,
              result: result.result,
              error: result.error,
              duration: result.totalDuration,
            }),
          }],
        };
      } catch (err) {
        const errorMsg = err instanceof Error ? err.message : String(err);
        return {
          content: [{ type: 'text', text: errorMsg }],
          isError: true,
        };
      }
    },
  };
}
