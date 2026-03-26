import { describe, it, expect } from 'vitest';
import { ensureAdditionalPropertiesFalse } from '@/lib/providers/schema-utils';

describe('ensureAdditionalPropertiesFalse', () => {
  it('adds additionalProperties: false to a flat object schema', () => {
    const schema = {
      type: 'object',
      properties: {
        name: { type: 'string' },
      },
      required: ['name'],
    };

    const result = ensureAdditionalPropertiesFalse(schema);

    expect(result).toEqual({
      type: 'object',
      properties: {
        name: { type: 'string' },
      },
      required: ['name'],
      additionalProperties: false,
    });
  });

  it('adds additionalProperties: false recursively to nested objects', () => {
    const schema = {
      type: 'object',
      properties: {
        address: {
          type: 'object',
          properties: {
            street: { type: 'string' },
          },
        },
      },
    };

    const result = ensureAdditionalPropertiesFalse(schema);

    expect(result.additionalProperties).toBe(false);
    const address = (result.properties as Record<string, Record<string, unknown>>).address;
    expect(address.additionalProperties).toBe(false);
  });

  it('handles array items that are objects', () => {
    const schema = {
      type: 'object',
      properties: {
        items: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
            },
          },
        },
      },
    };

    const result = ensureAdditionalPropertiesFalse(schema);

    const itemsSchema = (result.properties as Record<string, Record<string, unknown>>).items;
    const arrayItems = itemsSchema.items as Record<string, unknown>;
    expect(arrayItems.additionalProperties).toBe(false);
  });

  it('does not overwrite existing additionalProperties: false', () => {
    const schema = {
      type: 'object',
      properties: { a: { type: 'string' } },
      additionalProperties: false,
    };

    const result = ensureAdditionalPropertiesFalse(schema);

    expect(result.additionalProperties).toBe(false);
  });

  it('overrides explicit additionalProperties: true to false', () => {
    const schema = {
      type: 'object',
      properties: {
        metadata: {
          type: 'object',
          additionalProperties: true,
        },
      },
    };

    const result = ensureAdditionalPropertiesFalse(schema);

    expect(result.additionalProperties).toBe(false);
    const metadata = (result.properties as Record<string, Record<string, unknown>>).metadata;
    expect(metadata.additionalProperties).toBe(false);
  });

  it('recurses into anyOf/oneOf/allOf combinators', () => {
    const schema = {
      anyOf: [
        {
          type: 'object',
          properties: { a: { type: 'string' } },
        },
        {
          type: 'object',
          properties: { b: { type: 'number' } },
        },
      ],
    };

    const result = ensureAdditionalPropertiesFalse(schema);

    const variants = result.anyOf as Record<string, unknown>[];
    expect(variants[0].additionalProperties).toBe(false);
    expect(variants[1].additionalProperties).toBe(false);
  });

  it('recurses into $defs', () => {
    const schema = {
      type: 'object',
      properties: {},
      $defs: {
        Foo: {
          type: 'object',
          properties: { x: { type: 'number' } },
        },
      },
    };

    const result = ensureAdditionalPropertiesFalse(schema);

    const defs = result.$defs as Record<string, Record<string, unknown>>;
    expect(defs.Foo.additionalProperties).toBe(false);
  });

  it('does not mutate the original schema', () => {
    const original = {
      type: 'object',
      properties: {
        name: { type: 'string' },
      },
    };

    const originalCopy = JSON.parse(JSON.stringify(original));
    ensureAdditionalPropertiesFalse(original);

    expect(original).toEqual(originalCopy);
  });

  it('leaves non-object types untouched', () => {
    const schema = {
      type: 'object',
      properties: {
        count: { type: 'number' },
        label: { type: 'string' },
        tags: {
          type: 'array',
          items: { type: 'string' },
        },
        active: { type: 'boolean' },
      },
    };

    const result = ensureAdditionalPropertiesFalse(schema);

    const props = result.properties as Record<string, Record<string, unknown>>;
    expect(props.count).toEqual({ type: 'number' });
    expect(props.label).toEqual({ type: 'string' });
    expect(props.tags).toEqual({ type: 'array', items: { type: 'string' } });
    expect(props.active).toEqual({ type: 'boolean' });
  });

  it('handles object node with properties but no explicit type', () => {
    const schema = {
      properties: {
        name: { type: 'string' },
      },
    };

    const result = ensureAdditionalPropertiesFalse(schema);

    expect(result.additionalProperties).toBe(false);
  });

  it('processes the SKILL_OUTPUT_SCHEMA-like structure correctly', () => {
    const schema = {
      type: 'object',
      properties: {
        name: { type: 'string' },
        inputSchema: { type: 'object', description: 'JSON Schema for input' },
        outputSchema: { type: 'object', description: 'JSON Schema for output' },
        manifest: {
          type: 'object',
          properties: {
            oauth: { type: 'array' },
            sandbox: { type: 'object' },
          },
        },
      },
      required: ['name'],
    };

    const result = ensureAdditionalPropertiesFalse(schema);
    const props = result.properties as Record<string, Record<string, unknown>>;

    // Root gets it
    expect(result.additionalProperties).toBe(false);
    // Nested objects without properties get it
    expect(props.inputSchema.additionalProperties).toBe(false);
    expect(props.outputSchema.additionalProperties).toBe(false);
    // manifest and its nested sandbox
    expect(props.manifest.additionalProperties).toBe(false);
    const manifestProps = props.manifest.properties as Record<string, Record<string, unknown>>;
    expect(manifestProps.sandbox.additionalProperties).toBe(false);
  });

  it('overrides additionalProperties that is a schema object to false', () => {
    const schema = {
      type: 'object',
      additionalProperties: {
        type: 'object',
        properties: {
          value: { type: 'string' },
        },
      },
    };

    const result = ensureAdditionalPropertiesFalse(schema);

    // Schema-valued additionalProperties is replaced with false
    expect(result.additionalProperties).toBe(false);
  });
});
