import { describe, it, expect } from 'vitest';
import { normalizeArgsToSchema } from '@/lib/skills/skill-args-normalizer';

describe('normalizeArgsToSchema', () => {
  it('wraps a string in an array when schema expects array of strings', () => {
    const schema = {
      type: 'object',
      properties: {
        to: { type: 'array', items: { type: 'string' } },
      },
    };
    const result = normalizeArgsToSchema({ to: 'user@example.com' }, schema);
    expect(result.to).toEqual(['user@example.com']);
  });

  it('leaves an array value untouched when schema expects array', () => {
    const schema = {
      type: 'object',
      properties: {
        to: { type: 'array', items: { type: 'string' } },
      },
    };
    const result = normalizeArgsToSchema({ to: ['a@b.com', 'c@d.com'] }, schema);
    expect(result.to).toEqual(['a@b.com', 'c@d.com']);
  });

  it('wraps a number in an array when schema expects array of numbers', () => {
    const schema = {
      type: 'object',
      properties: {
        ids: { type: 'array', items: { type: 'number' } },
      },
    };
    const result = normalizeArgsToSchema({ ids: 42 }, schema);
    expect(result.ids).toEqual([42]);
  });

  it('does not modify string values when schema expects string', () => {
    const schema = {
      type: 'object',
      properties: {
        subject: { type: 'string' },
      },
    };
    const result = normalizeArgsToSchema({ subject: 'Hello' }, schema);
    expect(result.subject).toBe('Hello');
  });

  it('does not modify values when property is not in schema', () => {
    const schema = {
      type: 'object',
      properties: {
        known: { type: 'string' },
      },
    };
    const result = normalizeArgsToSchema({ known: 'ok', extra: 'value' }, schema);
    expect(result.extra).toBe('value');
  });

  it('returns args unchanged when schema has no properties', () => {
    const schema = { type: 'object' };
    const args = { to: 'user@example.com' };
    const result = normalizeArgsToSchema(args, schema);
    expect(result).toEqual(args);
  });

  it('returns args unchanged when schema is empty', () => {
    const args = { to: 'user@example.com' };
    const result = normalizeArgsToSchema(args, {});
    expect(result).toEqual(args);
  });

  it('does not wrap null or undefined in an array', () => {
    const schema = {
      type: 'object',
      properties: {
        tags: { type: 'array', items: { type: 'string' } },
      },
    };
    expect(normalizeArgsToSchema({ tags: null }, schema).tags).toBeNull();
    expect(normalizeArgsToSchema({ tags: undefined }, schema).tags).toBeUndefined();
  });

  it('coerces string to number when schema expects number', () => {
    const schema = {
      type: 'object',
      properties: {
        maxResults: { type: 'number' },
      },
    };
    const result = normalizeArgsToSchema({ maxResults: '10' }, schema);
    expect(result.maxResults).toBe(10);
  });

  it('does not coerce non-numeric string to number', () => {
    const schema = {
      type: 'object',
      properties: {
        maxResults: { type: 'number' },
      },
    };
    const result = normalizeArgsToSchema({ maxResults: 'abc' }, schema);
    expect(result.maxResults).toBe('abc');
  });

  it('coerces string to integer when schema expects integer', () => {
    const schema = {
      type: 'object',
      properties: {
        count: { type: 'integer' },
      },
    };
    const result = normalizeArgsToSchema({ count: '5' }, schema);
    expect(result.count).toBe(5);
  });

  it('coerces string booleans when schema expects boolean', () => {
    const schema = {
      type: 'object',
      properties: {
        verbose: { type: 'boolean' },
      },
    };
    expect(normalizeArgsToSchema({ verbose: 'true' }, schema).verbose).toBe(true);
    expect(normalizeArgsToSchema({ verbose: 'false' }, schema).verbose).toBe(false);
  });

  it('handles multiple properties needing normalization', () => {
    const schema = {
      type: 'object',
      properties: {
        to: { type: 'array', items: { type: 'string' } },
        cc: { type: 'array', items: { type: 'string' } },
        subject: { type: 'string' },
        maxResults: { type: 'number' },
      },
    };
    const result = normalizeArgsToSchema(
      { to: 'a@b.com', cc: ['c@d.com'], subject: 'Hi', maxResults: '5' },
      schema,
    );
    expect(result).toEqual({
      to: ['a@b.com'],
      cc: ['c@d.com'],
      subject: 'Hi',
      maxResults: 5,
    });
  });
});
