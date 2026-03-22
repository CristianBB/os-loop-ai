import type { AgentDecision, AgentDecisionType } from '@/types';
import { ProviderError } from './provider-error';

const VALID_DECISION_TYPES: ReadonlySet<string> = new Set<AgentDecisionType>([
  'respond',
  'tool',
  'skill',
  'self_modify_document',
  'memory_write',
  'conversation_compact',
  'marketplace_search',
  'skill_install',
  'skill_generate_local',
  'skill_update_local',
  'request_approval',
  'finalize_run',
]);

const REQUIRED_FIELDS: Record<AgentDecisionType, string[]> = {
  respond: ['content'],
  tool: ['toolId', 'args'],
  skill: ['skillId', 'args'],
  self_modify_document: ['documentType', 'patch'],
  memory_write: ['category', 'content', 'metadata'],
  conversation_compact: [],
  marketplace_search: ['query'],
  skill_install: ['marketplaceSkillId'],
  skill_generate_local: ['description', 'constraints'],
  skill_update_local: ['skillId', 'changes'],
  request_approval: ['action', 'reason', 'options'],
  finalize_run: [],
};

export function parseDecisionsFromJson(
  raw: string,
  providerId: string,
): AgentDecision[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new ProviderError({
      code: 'invalid_response',
      message: `Failed to parse JSON response from provider: ${raw.slice(0, 200)}`,
      providerId,
    });
  }

  if (!Array.isArray(parsed)) {
    throw new ProviderError({
      code: 'invalid_response',
      message: 'Provider response is not an array of decisions',
      providerId,
    });
  }

  return parsed.map((item, index) => validateDecision(item, index, providerId));
}

function validateDecision(
  item: unknown,
  index: number,
  providerId: string,
): AgentDecision {
  if (typeof item !== 'object' || item === null) {
    throw new ProviderError({
      code: 'invalid_response',
      message: `Decision at index ${index} is not an object`,
      providerId,
    });
  }

  const obj = item as Record<string, unknown>;
  const type = obj.type;

  if (typeof type !== 'string' || !VALID_DECISION_TYPES.has(type)) {
    throw new ProviderError({
      code: 'invalid_response',
      message: `Decision at index ${index} has invalid type: ${String(type)}`,
      providerId,
    });
  }

  const required = REQUIRED_FIELDS[type as AgentDecisionType];
  for (const field of required) {
    if (!(field in obj)) {
      throw new ProviderError({
        code: 'invalid_response',
        message: `Decision at index ${index} (type "${type}") is missing required field: ${field}`,
        providerId,
      });
    }
  }

  return item as AgentDecision;
}
