import { describe, it, expect } from 'vitest';
import {
  createRedactionContext,
  redactString,
} from '@/lib/secrets/secret-redaction-service';

describe('createRedactionContext', () => {
  it('creates context from a secrets map', () => {
    const secrets = new Map([['id1', 'value1']]);
    const ctx = createRedactionContext(secrets);
    expect(ctx.secrets).toBe(secrets);
  });
});

describe('redactString', () => {
  it('returns text unchanged when no secrets', () => {
    const ctx = createRedactionContext(new Map());
    expect(redactString('hello world', ctx)).toBe('hello world');
  });

  it('redacts a single secret value to placeholder', () => {
    const ctx = createRedactionContext(new Map([['sec-1', 'my-api-key']]));
    expect(redactString('token: my-api-key', ctx)).toBe(
      'token: __OSL_SECRET[sec-1]__',
    );
  });

  it('redacts multiple occurrences of the same secret', () => {
    const ctx = createRedactionContext(new Map([['s', 'abc']]));
    expect(redactString('abc and abc again', ctx)).toBe(
      '__OSL_SECRET[s]__ and __OSL_SECRET[s]__ again',
    );
  });

  it('redacts multiple different secrets', () => {
    const ctx = createRedactionContext(
      new Map([
        ['a', 'alpha'],
        ['b', 'beta'],
      ]),
    );
    const result = redactString('alpha then beta', ctx);
    expect(result).toBe('__OSL_SECRET[a]__ then __OSL_SECRET[b]__');
  });

  it('handles secret values containing regex special characters', () => {
    const ctx = createRedactionContext(new Map([['s', 'a+b.c$d']]));
    expect(redactString('value is a+b.c$d here', ctx)).toBe(
      'value is __OSL_SECRET[s]__ here',
    );
  });

  it('prefers longest match when secrets overlap', () => {
    const ctx = createRedactionContext(
      new Map([
        ['short', 'abc'],
        ['long', 'abcdef'],
      ]),
    );
    const result = redactString('prefix abcdef suffix', ctx);
    expect(result).toBe('prefix __OSL_SECRET[long]__ suffix');
  });

  it('skips empty string secrets', () => {
    const ctx = createRedactionContext(
      new Map([
        ['empty', ''],
        ['real', 'secret'],
      ]),
    );
    expect(redactString('my secret data', ctx)).toBe(
      'my __OSL_SECRET[real]__ data',
    );
  });

  it('handles multiline text', () => {
    const ctx = createRedactionContext(new Map([['t', 'tok123']]));
    const input = 'line1: tok123\nline2: tok123\nline3: safe';
    const expected =
      'line1: __OSL_SECRET[t]__\nline2: __OSL_SECRET[t]__\nline3: safe';
    expect(redactString(input, ctx)).toBe(expected);
  });

  it('does not modify text that looks like placeholders but is not a secret value', () => {
    const ctx = createRedactionContext(new Map([['x', 'real-secret']]));
    const input = '__OSL_SECRET[x]__ is a placeholder, not real-secret';
    expect(redactString(input, ctx)).toBe(
      '__OSL_SECRET[x]__ is a placeholder, not __OSL_SECRET[x]__',
    );
  });
});
