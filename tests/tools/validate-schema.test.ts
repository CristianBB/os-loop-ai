import { describe, it, expect } from 'vitest';
import { validateAgainstSchema } from '@/lib/tools/validate-schema';

describe('validateAgainstSchema', () => {
  const objectSchema = {
    type: 'object',
    properties: {
      name: { type: 'string' },
      age: { type: 'number' },
      active: { type: 'boolean' },
    },
    required: ['name', 'age'],
  };

  it('accepts valid data matching all required fields', () => {
    const result = validateAgainstSchema({ name: 'Alice', age: 30 }, objectSchema);
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('accepts data with optional fields present', () => {
    const result = validateAgainstSchema({ name: 'Alice', age: 30, active: true }, objectSchema);
    expect(result.valid).toBe(true);
  });

  it('rejects missing required property', () => {
    const result = validateAgainstSchema({ name: 'Alice' }, objectSchema);
    expect(result.valid).toBe(false);
    expect(result.errors).toContainEqual(
      expect.objectContaining({ path: 'age', message: expect.stringContaining('required') }),
    );
  });

  it('rejects wrong type for a property', () => {
    const result = validateAgainstSchema({ name: 'Alice', age: 'thirty' }, objectSchema);
    expect(result.valid).toBe(false);
    expect(result.errors).toContainEqual(
      expect.objectContaining({ path: 'age' }),
    );
  });

  it('validates nested objects', () => {
    const schema = {
      type: 'object',
      properties: {
        address: {
          type: 'object',
          properties: {
            city: { type: 'string' },
          },
          required: ['city'],
        },
      },
      required: ['address'],
    };
    const result = validateAgainstSchema({ address: { city: 123 } }, schema);
    expect(result.valid).toBe(false);
    expect(result.errors).toContainEqual(
      expect.objectContaining({ path: 'address.city' }),
    );
  });

  it('validates array items', () => {
    const schema = {
      type: 'object',
      properties: {
        tags: {
          type: 'array',
          items: { type: 'string' },
        },
      },
      required: ['tags'],
    };

    const valid = validateAgainstSchema({ tags: ['a', 'b'] }, schema);
    expect(valid.valid).toBe(true);

    const invalid = validateAgainstSchema({ tags: ['a', 42] }, schema);
    expect(invalid.valid).toBe(false);
    expect(invalid.errors).toContainEqual(
      expect.objectContaining({ path: 'tags[1]' }),
    );
  });

  it('validates string enum', () => {
    const schema = {
      type: 'object',
      properties: {
        status: { type: 'string', enum: ['active', 'inactive'] },
      },
      required: ['status'],
    };

    expect(validateAgainstSchema({ status: 'active' }, schema).valid).toBe(true);
    const result = validateAgainstSchema({ status: 'unknown' }, schema);
    expect(result.valid).toBe(false);
    expect(result.errors).toContainEqual(
      expect.objectContaining({ path: 'status' }),
    );
  });

  it('validates number minimum and maximum', () => {
    const schema = {
      type: 'object',
      properties: {
        score: { type: 'number', minimum: 0, maximum: 100 },
      },
      required: ['score'],
    };

    expect(validateAgainstSchema({ score: 50 }, schema).valid).toBe(true);
    expect(validateAgainstSchema({ score: -1 }, schema).valid).toBe(false);
    expect(validateAgainstSchema({ score: 101 }, schema).valid).toBe(false);
  });

  it('validates string minLength and maxLength', () => {
    const schema = {
      type: 'object',
      properties: {
        code: { type: 'string', minLength: 2, maxLength: 5 },
      },
      required: ['code'],
    };

    expect(validateAgainstSchema({ code: 'ab' }, schema).valid).toBe(true);
    expect(validateAgainstSchema({ code: 'a' }, schema).valid).toBe(false);
    expect(validateAgainstSchema({ code: 'abcdef' }, schema).valid).toBe(false);
  });

  it('validates string pattern', () => {
    const schema = {
      type: 'object',
      properties: {
        email: { type: 'string', pattern: '^[^@]+@[^@]+$' },
      },
      required: ['email'],
    };

    expect(validateAgainstSchema({ email: 'a@b.com' }, schema).valid).toBe(true);
    expect(validateAgainstSchema({ email: 'invalid' }, schema).valid).toBe(false);
  });

  it('rejects additional properties when additionalProperties is false', () => {
    const schema = {
      type: 'object',
      properties: { name: { type: 'string' } },
      required: ['name'],
      additionalProperties: false,
    };

    expect(validateAgainstSchema({ name: 'Alice' }, schema).valid).toBe(true);
    const result = validateAgainstSchema({ name: 'Alice', extra: 'x' }, schema);
    expect(result.valid).toBe(false);
    expect(result.errors).toContainEqual(
      expect.objectContaining({ path: 'extra' }),
    );
  });

  it('allows additional properties by default', () => {
    const schema = {
      type: 'object',
      properties: { name: { type: 'string' } },
      required: ['name'],
    };
    expect(validateAgainstSchema({ name: 'Alice', extra: 'x' }, schema).valid).toBe(true);
  });

  it('accepts empty object against schema with no required properties', () => {
    const schema = {
      type: 'object',
      properties: { name: { type: 'string' } },
    };
    expect(validateAgainstSchema({}, schema).valid).toBe(true);
  });

  it('accepts any object against schema with type object only', () => {
    const schema = { type: 'object' };
    expect(validateAgainstSchema({ anything: 'goes' }, schema).valid).toBe(true);
  });

  it('rejects non-object when schema type is object', () => {
    const schema = { type: 'object', properties: {} };
    const result = validateAgainstSchema('not an object', schema);
    expect(result.valid).toBe(false);
  });

  it('validates null type', () => {
    const schema = {
      type: 'object',
      properties: { value: { type: 'null' } },
      required: ['value'],
    };
    expect(validateAgainstSchema({ value: null }, schema).valid).toBe(true);
    expect(validateAgainstSchema({ value: 'x' }, schema).valid).toBe(false);
  });
});
