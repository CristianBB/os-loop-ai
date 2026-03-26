import { describe, it, expect } from 'vitest';
import { SKILL_OUTPUT_SCHEMA, SkillOutputZodSchema, ManifestSchema, paramArrayToJsonSchema } from '@/lib/skills/skill-output-schema';
import type { SchemaParamDefinition, SkillOutput } from '@/lib/skills/skill-output-schema';

describe('SKILL_OUTPUT_SCHEMA', () => {
  it('has a valid name', () => {
    expect(SKILL_OUTPUT_SCHEMA.name).toBe('skill_output');
  });

  it('has a description', () => {
    expect(SKILL_OUTPUT_SCHEMA.description).toBeTruthy();
  });

  it('exposes a zodSchema', () => {
    expect(SKILL_OUTPUT_SCHEMA.zodSchema).toBeDefined();
    expect(SKILL_OUTPUT_SCHEMA.zodSchema).toBe(SkillOutputZodSchema);
  });

  it('validates a complete skill output with manifestJson as string', () => {
    const valid: SkillOutput = {
      name: 'test-skill',
      description: 'A test skill',
      capabilities: ['test'],
      inputSchema: [{ name: 'input', type: 'string', description: 'Input', required: true }],
      outputSchema: [{ name: 'output', type: 'string', description: 'Output', required: true }],
      moduleSource: 'export function execute() {}',
      manifestJson: JSON.stringify({
        oauth: [],
        llmUsage: [],
        wasm: [],
        permissions: [],
        requiredBindings: [],
        sandbox: {
          isolation: 'standard',
          maxExecutionMs: 5000,
          maxMemoryMB: 128,
          allowedGlobals: [],
          networkRules: [],
        },
      }),
    };

    const result = SkillOutputZodSchema.safeParse(valid);
    expect(result.success).toBe(true);
  });

  it('rejects missing required fields', () => {
    const result = SkillOutputZodSchema.safeParse({ name: 'incomplete' });
    expect(result.success).toBe(false);
  });

  it('requires all top-level fields', () => {
    const shape = SkillOutputZodSchema.shape;
    expect(shape.name).toBeDefined();
    expect(shape.description).toBeDefined();
    expect(shape.capabilities).toBeDefined();
    expect(shape.inputSchema).toBeDefined();
    expect(shape.outputSchema).toBeDefined();
    expect(shape.moduleSource).toBeDefined();
    expect(shape.manifestJson).toBeDefined();
  });

  it('manifestJson is a string field in the wire schema', () => {
    const valid = {
      name: 'test',
      description: 'test',
      capabilities: ['test'],
      inputSchema: [],
      outputSchema: [],
      moduleSource: 'export function execute() {}',
      manifestJson: '{}',
    };
    const result = SkillOutputZodSchema.safeParse(valid);
    expect(result.success).toBe(true);
  });

  it('rejects manifestJson when not a string', () => {
    const invalid = {
      name: 'test',
      description: 'test',
      capabilities: ['test'],
      inputSchema: [],
      outputSchema: [],
      moduleSource: 'export function execute() {}',
      manifestJson: { oauth: [] },
    };
    const result = SkillOutputZodSchema.safeParse(invalid);
    expect(result.success).toBe(false);
  });
});

describe('ManifestSchema', () => {
  it('validates a complete manifest object', () => {
    const valid = {
      oauth: [],
      llmUsage: [],
      wasm: [],
      permissions: [],
      requiredBindings: [],
      sandbox: {
        isolation: 'standard',
        maxExecutionMs: 5000,
        maxMemoryMB: 128,
        allowedGlobals: [],
        networkRules: [],
      },
    };
    const result = ManifestSchema.safeParse(valid);
    expect(result.success).toBe(true);
  });

  it('has expected sub-fields', () => {
    const shape = ManifestSchema.shape;
    expect(shape.oauth).toBeDefined();
    expect(shape.llmUsage).toBeDefined();
    expect(shape.wasm).toBeDefined();
    expect(shape.permissions).toBeDefined();
    expect(shape.requiredBindings).toBeDefined();
    expect(shape.sandbox).toBeDefined();
  });
});

describe('paramArrayToJsonSchema', () => {
  it('converts param definitions to JSON Schema', () => {
    const params: SchemaParamDefinition[] = [
      { name: 'text', type: 'string', description: 'Input text', required: true },
      { name: 'maxLength', type: 'number', description: 'Max length', required: false },
    ];

    const schema = paramArrayToJsonSchema(params);

    expect(schema).toEqual({
      type: 'object',
      properties: {
        text: { type: 'string', description: 'Input text' },
        maxLength: { type: 'number', description: 'Max length' },
      },
      required: ['text'],
    });
  });

  it('handles empty params', () => {
    const schema = paramArrayToJsonSchema([]);
    expect(schema).toEqual({ type: 'object', properties: {}, required: [] });
  });

  it('omits description from property when empty', () => {
    const params: SchemaParamDefinition[] = [
      { name: 'id', type: 'string', description: '', required: true },
    ];

    const schema = paramArrayToJsonSchema(params);
    const props = schema.properties as Record<string, Record<string, string>>;

    expect(props.id).toEqual({ type: 'string' });
  });
});
