import { describe, it, expect } from 'vitest';
import { SKILL_OUTPUT_SCHEMA } from '@/lib/skills/skill-output-schema';

describe('SKILL_OUTPUT_SCHEMA', () => {
  it('has a valid name', () => {
    expect(SKILL_OUTPUT_SCHEMA.name).toBe('skill_output');
  });

  it('has a description', () => {
    expect(SKILL_OUTPUT_SCHEMA.description).toBeTruthy();
  });

  it('requires the expected top-level fields', () => {
    const required = SKILL_OUTPUT_SCHEMA.schema.required as string[];
    expect(required).toContain('name');
    expect(required).toContain('description');
    expect(required).toContain('capabilities');
    expect(required).toContain('inputSchema');
    expect(required).toContain('outputSchema');
    expect(required).toContain('moduleSource');
  });

  it('defines properties for all required fields', () => {
    const props = SKILL_OUTPUT_SCHEMA.schema.properties as Record<string, unknown>;
    expect(props.name).toBeDefined();
    expect(props.description).toBeDefined();
    expect(props.capabilities).toBeDefined();
    expect(props.inputSchema).toBeDefined();
    expect(props.outputSchema).toBeDefined();
    expect(props.moduleSource).toBeDefined();
    expect(props.manifest).toBeDefined();
  });

  it('defines manifest sub-fields', () => {
    const props = SKILL_OUTPUT_SCHEMA.schema.properties as Record<string, Record<string, unknown>>;
    const manifestProps = (props.manifest as Record<string, Record<string, unknown>>).properties as Record<string, unknown>;
    expect(manifestProps.oauth).toBeDefined();
    expect(manifestProps.llmUsage).toBeDefined();
    expect(manifestProps.wasm).toBeDefined();
    expect(manifestProps.permissions).toBeDefined();
    expect(manifestProps.requiredBindings).toBeDefined();
    expect(manifestProps.sandbox).toBeDefined();
  });

  it('schema type is object', () => {
    expect(SKILL_OUTPUT_SCHEMA.schema.type).toBe('object');
  });
});
