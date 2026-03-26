import type { StructuredOutputSchema } from '@/types';

export const SKILL_OUTPUT_SCHEMA: StructuredOutputSchema = {
  name: 'skill_output',
  description: 'A complete skill definition with metadata and TypeScript source code',
  schema: {
    type: 'object',
    properties: {
      name: { type: 'string', description: 'kebab-case skill name' },
      description: { type: 'string', description: 'What the skill does' },
      capabilities: {
        type: 'array',
        items: { type: 'string' },
        description: 'Capability tags for the skill',
      },
      inputSchema: {
        type: 'object',
        description: 'JSON Schema for the skill input',
      },
      outputSchema: {
        type: 'object',
        description: 'JSON Schema for the skill output',
      },
      moduleSource: {
        type: 'string',
        description: 'Raw TypeScript source code for the skill module. Must export an execute function.',
      },
      manifest: {
        type: 'object',
        description: 'Skill manifest with oauth, llmUsage, permissions, sandbox, etc.',
        properties: {
          oauth: { type: 'array' },
          llmUsage: { type: 'array' },
          wasm: { type: 'array' },
          permissions: { type: 'array' },
          requiredBindings: { type: 'array' },
          sandbox: { type: 'object' },
        },
      },
    },
    required: ['name', 'description', 'capabilities', 'inputSchema', 'outputSchema', 'moduleSource'],
  },
};
