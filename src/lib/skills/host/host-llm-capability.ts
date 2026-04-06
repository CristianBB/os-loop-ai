import type {
  SkillHostLlm,
  SkillLlmRequest,
  SkillLlmResponse,
  LlmProvider,
  UUIDv7,
  IsoDateString,
  RuntimeEventType,
  RuntimeEventOf,
} from '@/types';
import type { SkillLlmUsageDeclaration } from '@/types/skill-manifest';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import { jsonSchemaToZod } from './json-schema-to-zod';

export interface HostLlmDeps {
  llmProvider: LlmProvider;
  declaredUsage: SkillLlmUsageDeclaration[];
  eventBus: RuntimeEventBus;
  runId: UUIDv7;
  skillId: UUIDv7;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
  onLlmCall: () => void;
}

function makeEvent<T extends RuntimeEventType>(
  deps: HostLlmDeps,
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

export function createHostLlm(deps: HostLlmDeps): SkillHostLlm {
  return {
    async complete(request: SkillLlmRequest): Promise<SkillLlmResponse> {
      // Validate purposeId against declared llmUsage
      const declaration = deps.declaredUsage.find((d) => d.purposeId === request.purposeId);
      if (!declaration) {
        throw new Error(
          `LLM call with purposeId "${request.purposeId}" is not declared in the skill manifest. ` +
          `Declared purposes: ${deps.declaredUsage.map((d) => d.purposeId).join(', ') || '(none)'}`,
        );
      }

      deps.onLlmCall();

      const messages = request.messages.map((m) => ({
        role: m.role as 'user' | 'assistant',
        content: m.content,
      }));

      // Structured output path: convert JSON Schema → Zod, call generateStructuredResponse
      if (request.outputSchema) {
        const zodSchema = jsonSchemaToZod(request.outputSchema.schema);
        const structured = await deps.llmProvider.generateStructuredResponse(
          request.systemPrompt,
          messages,
          {
            name: request.outputSchema.name,
            description: request.outputSchema.description,
            zodSchema,
          },
        );

        const text = JSON.stringify(structured);
        const tokensUsed = {
          prompt: request.messages.reduce((sum, m) => sum + m.content.length, 0),
          completion: text.length,
        };

        deps.eventBus.emit(
          makeEvent(deps, 'skill.llm.called', {
            skillId: deps.skillId,
            purposeId: request.purposeId,
            tokensUsed,
          }),
        );

        return { text, tokensUsed, structured };
      }

      // Standard text path
      const response = await deps.llmProvider.generateResponse(
        request.systemPrompt,
        messages,
        [],
      );

      const tokensUsed = {
        prompt: request.messages.reduce((sum, m) => sum + m.content.length, 0),
        completion: response.textContent?.length ?? 0,
      };

      // Emit audit event
      deps.eventBus.emit(
        makeEvent(deps, 'skill.llm.called', {
          skillId: deps.skillId,
          purposeId: request.purposeId,
          tokensUsed,
        }),
      );

      return {
        text: response.textContent ?? '',
        tokensUsed,
      };
    },
  };
}
