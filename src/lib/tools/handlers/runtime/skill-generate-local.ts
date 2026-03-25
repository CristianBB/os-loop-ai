import type { ToolManifest, UUIDv7, SkillOAuthDefinition } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';
import type { SkillGenerationResult, ParsedSkillOutput } from '@/lib/skills/skill-generation-service';

export interface SkillGenerateLocalDeps {
  generate: (description: string, constraints: string[]) => Promise<SkillGenerationResult>;
  generateWithContext?: (
    partialContext: ParsedSkillOutput,
    userProvidedOAuth: Record<string, Partial<SkillOAuthDefinition>>,
  ) => Promise<SkillGenerationResult>;
}

export const SKILL_GENERATE_LOCAL_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-000000000206' as UUIDv7,
  name: 'skill_generate_local',
  description: 'Generate a new local skill from a description. Only use after marketplace_search returns no results.',
  version: '1.0.0',
  inputSchema: {
    type: 'object',
    properties: {
      description: { type: 'string', description: 'Description of the skill to generate' },
      constraints: { type: 'array', items: { type: 'string' }, description: 'Constraints for the generated skill' },
      partialContext: { type: 'object', description: 'Partial skill context from a previous needs_user_input response' },
      userProvidedOAuth: { type: 'object', description: 'User-provided OAuth fields keyed by providerId' },
    },
    required: ['description', 'constraints'],
    additionalProperties: false,
  },
  outputSchema: {
    type: 'object',
    properties: {
      status: { type: 'string', enum: ['success', 'needs_user_input', 'error'] },
      skillId: { type: 'string' },
      skillName: { type: 'string' },
      missingOAuthFields: { type: 'object' },
      questions: { type: 'array', items: { type: 'string' } },
      error: { type: 'string' },
      requiredBindings: {
        type: 'array',
        description: 'Credential bindings the skill needs configured before it can run. Each binding must be set up in the vault.',
        items: {
          type: 'object',
          properties: {
            name: { type: 'string', description: 'Human-readable binding name' },
            scope: { type: 'string', description: 'Binding scope identifier' },
            description: { type: 'string', description: 'What this binding is for' },
            required: { type: 'boolean', description: 'Whether the binding is mandatory' },
          },
        },
      },
    },
    required: ['status'],
  },
  permissions: [],
  requiredBindings: [],
  networkRequirements: [],
};

export function createSkillGenerateLocalHandler(deps: SkillGenerateLocalDeps): ToolHandler {
  return {
    manifest: SKILL_GENERATE_LOCAL_MANIFEST,
    async execute(args: Record<string, unknown>, _context: ToolExecutionContext): Promise<unknown> {
      const description = args.description as string;
      const rawConstraints = args.constraints;
      const constraints: string[] = Array.isArray(rawConstraints)
        ? rawConstraints
        : typeof rawConstraints === 'string'
          ? rawConstraints.split('\n').map((l) => l.replace(/^[-*•]\s*/, '').trim()).filter(Boolean)
          : [];
      const partialContext = args.partialContext as ParsedSkillOutput | undefined;
      const userProvidedOAuth = args.userProvidedOAuth as Record<string, Partial<SkillOAuthDefinition>> | undefined;

      // Retry path: user provided missing OAuth data
      if (partialContext && userProvidedOAuth && deps.generateWithContext) {
        return await deps.generateWithContext(partialContext, userProvidedOAuth);
      }

      return await deps.generate(description, constraints);
    },
  };
}
