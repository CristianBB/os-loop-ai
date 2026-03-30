import { describe, it, expect } from 'vitest';
import { sanitizeToolArgs, summarizeToolResult } from '@/lib/mcp/audit/mcp-audit-service';

describe('sanitizeToolArgs', () => {
  it('redacts keys matching secret patterns', () => {
    const args = {
      query: 'hello',
      api_key: 'sk-123456',
      auth_token: 'bearer xyz',
      password: 'hunter2',
    };

    const sanitized = sanitizeToolArgs(args);
    expect(sanitized.query).toBe('hello');
    expect(sanitized.api_key).toBe('[REDACTED]');
    expect(sanitized.auth_token).toBe('[REDACTED]');
    expect(sanitized.password).toBe('[REDACTED]');
  });

  it('truncates long string values', () => {
    const longString = 'a'.repeat(300);
    const sanitized = sanitizeToolArgs({ content: longString });
    expect((sanitized.content as string).length).toBeLessThan(300);
    expect((sanitized.content as string).endsWith('...')).toBe(true);
  });

  it('summarizes arrays', () => {
    const sanitized = sanitizeToolArgs({ items: [1, 2, 3] });
    expect(sanitized.items).toBe('[Array(3)]');
  });

  it('recursively sanitizes nested objects', () => {
    const sanitized = sanitizeToolArgs({
      config: { secret_key: 'hidden', name: 'visible' },
    });
    expect((sanitized.config as Record<string, unknown>).secret_key).toBe('[REDACTED]');
    expect((sanitized.config as Record<string, unknown>).name).toBe('visible');
  });

  it('preserves primitive values', () => {
    const sanitized = sanitizeToolArgs({ count: 42, enabled: true, tag: null as unknown as string });
    expect(sanitized.count).toBe(42);
    expect(sanitized.enabled).toBe(true);
  });
});

describe('summarizeToolResult', () => {
  it('returns "null" for null/undefined', () => {
    expect(summarizeToolResult(null)).toBe('null');
    expect(summarizeToolResult(undefined)).toBe('null');
  });

  it('truncates long strings', () => {
    const longString = 'b'.repeat(600);
    const summary = summarizeToolResult(longString);
    expect(summary.length).toBeLessThanOrEqual(503); // 500 + '...'
    expect(summary.endsWith('...')).toBe(true);
  });

  it('stringifies numbers and booleans', () => {
    expect(summarizeToolResult(42)).toBe('42');
    expect(summarizeToolResult(true)).toBe('true');
  });

  it('summarizes arrays with count', () => {
    expect(summarizeToolResult([1, 2, 3, 4, 5])).toBe('[Array(5)]');
  });

  it('stringifies objects as JSON with truncation', () => {
    const obj = { key: 'value', nested: { deep: true } };
    const summary = summarizeToolResult(obj);
    expect(summary).toContain('key');
    expect(summary).toContain('value');
  });

  it('truncates large objects', () => {
    const largeObj: Record<string, string> = {};
    for (let i = 0; i < 100; i++) {
      largeObj[`key_${i}`] = 'value_' + 'x'.repeat(50);
    }
    const summary = summarizeToolResult(largeObj);
    expect(summary.length).toBeLessThanOrEqual(503);
  });
});
