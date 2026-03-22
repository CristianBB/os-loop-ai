import { describe, it, expect } from 'vitest';
import { createLocalDatetimeHandler, LOCAL_DATETIME_MANIFEST } from '@/lib/tools/handlers/local-datetime';
import { validateAgainstSchema } from '@/lib/tools/validate-schema';
import { validateManifest } from '@/lib/tools/validate-manifest';
import type { UUIDv7 } from '@/types';

const context = {
  runId: '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7,
  executionId: '01942e8f-8e3a-7000-8000-000000000002' as UUIDv7,
  policySet: null,
};

describe('local_datetime tool', () => {
  it('has a valid manifest', () => {
    const result = validateManifest(LOCAL_DATETIME_MANIFEST);
    expect(result.valid).toBe(true);
  });

  it('requires no permissions', () => {
    expect(LOCAL_DATETIME_MANIFEST.permissions).toHaveLength(0);
    expect(LOCAL_DATETIME_MANIFEST.networkRequirements).toHaveLength(0);
  });

  it('returns all expected fields', async () => {
    const handler = createLocalDatetimeHandler();
    const result = (await handler.execute({}, context)) as Record<string, unknown>;

    expect(result).toHaveProperty('date');
    expect(result).toHaveProperty('time');
    expect(result).toHaveProperty('timezone');
    expect(result).toHaveProperty('iso');
    expect(result).toHaveProperty('dayOfWeek');
    expect(result).toHaveProperty('timestamp');
  });

  it('returns date in YYYY-MM-DD format', async () => {
    const handler = createLocalDatetimeHandler();
    const result = (await handler.execute({}, context)) as Record<string, unknown>;
    expect(result.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('returns a valid ISO 8601 string', async () => {
    const handler = createLocalDatetimeHandler();
    const result = (await handler.execute({}, context)) as Record<string, unknown>;
    const parsed = new Date(result.iso as string);
    expect(parsed.toISOString()).toBe(result.iso);
  });

  it('returns a valid day name', async () => {
    const handler = createLocalDatetimeHandler();
    const result = (await handler.execute({}, context)) as Record<string, unknown>;
    const validDays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    expect(validDays).toContain(result.dayOfWeek);
  });

  it('returns timestamp as a number', async () => {
    const handler = createLocalDatetimeHandler();
    const result = (await handler.execute({}, context)) as Record<string, unknown>;
    expect(typeof result.timestamp).toBe('number');
    expect(result.timestamp).toBeGreaterThan(0);
  });

  it('output validates against its own outputSchema', async () => {
    const handler = createLocalDatetimeHandler();
    const result = await handler.execute({}, context);
    const validation = validateAgainstSchema(result, LOCAL_DATETIME_MANIFEST.outputSchema);
    expect(validation.valid).toBe(true);
  });
});
