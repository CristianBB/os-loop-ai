import { describe, it, expect } from 'vitest';
import { jsonSchemaToZod } from '@/lib/skills/host/json-schema-to-zod';

describe('jsonSchemaToZod', () => {
  it('converts a string schema', () => {
    const zod = jsonSchemaToZod({ type: 'string' });
    expect(zod.parse('hello')).toBe('hello');
    expect(() => zod.parse(42)).toThrow();
  });

  it('converts a number schema', () => {
    const zod = jsonSchemaToZod({ type: 'number' });
    expect(zod.parse(42)).toBe(42);
    expect(() => zod.parse('nope')).toThrow();
  });

  it('converts an integer schema as number', () => {
    const zod = jsonSchemaToZod({ type: 'integer' });
    expect(zod.parse(7)).toBe(7);
  });

  it('converts a boolean schema', () => {
    const zod = jsonSchemaToZod({ type: 'boolean' });
    expect(zod.parse(true)).toBe(true);
    expect(() => zod.parse('yes')).toThrow();
  });

  it('converts an array of strings', () => {
    const zod = jsonSchemaToZod({ type: 'array', items: { type: 'string' } });
    expect(zod.parse(['a', 'b'])).toEqual(['a', 'b']);
    expect(() => zod.parse([1, 2])).toThrow();
  });

  it('converts a string enum', () => {
    const zod = jsonSchemaToZod({ type: 'string', enum: ['a', 'b', 'c'] });
    expect(zod.parse('a')).toBe('a');
    expect(() => zod.parse('d')).toThrow();
  });

  it('converts an object with required and optional properties', () => {
    const zod = jsonSchemaToZod({
      type: 'object',
      properties: {
        body: { type: 'string' },
        score: { type: 'number' },
      },
      required: ['body'],
    });

    expect(zod.parse({ body: 'hello' })).toEqual({ body: 'hello' });
    expect(zod.parse({ body: 'hello', score: 5 })).toEqual({ body: 'hello', score: 5 });
    expect(() => zod.parse({ score: 5 })).toThrow();
  });

  it('converts a nested object', () => {
    const zod = jsonSchemaToZod({
      type: 'object',
      properties: {
        body: { type: 'string' },
        metadata: {
          type: 'object',
          properties: {
            tags: { type: 'array', items: { type: 'string' } },
          },
          required: ['tags'],
        },
      },
      required: ['body', 'metadata'],
    });

    const result = zod.parse({ body: 'test', metadata: { tags: ['a'] } });
    expect(result).toEqual({ body: 'test', metadata: { tags: ['a'] } });
  });

  it('returns z.unknown() for unrecognized schemas', () => {
    const zod = jsonSchemaToZod({});
    expect(zod.parse('anything')).toBe('anything');
    expect(zod.parse(42)).toBe(42);
  });

  it('converts the common PhaseArtifactOutput schema used by skills', () => {
    const schema = {
      type: 'object',
      properties: {
        body: { type: 'string' },
      },
      required: ['body'],
    };
    const zod = jsonSchemaToZod(schema);

    const valid = { body: '# Phase Summary\n\nAll good.' };
    expect(zod.parse(valid)).toEqual(valid);
    expect(() => zod.parse({})).toThrow();
  });
});
