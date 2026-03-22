import type { ToolManifest, UUIDv7 } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../tool-handler';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const LOCAL_DATETIME_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-000000000101' as UUIDv7,
  name: 'local_datetime',
  description: 'Returns the current local date, time, timezone, ISO string, day of week, and Unix timestamp.',
  version: '1.0.0',
  inputSchema: {
    type: 'object',
    properties: {},
    required: [],
    additionalProperties: false,
  },
  outputSchema: {
    type: 'object',
    properties: {
      date: { type: 'string' },
      time: { type: 'string' },
      timezone: { type: 'string' },
      iso: { type: 'string' },
      dayOfWeek: { type: 'string' },
      timestamp: { type: 'number' },
    },
    required: ['date', 'time', 'timezone', 'iso', 'dayOfWeek', 'timestamp'],
  },
  permissions: [],
  requiredBindings: [],
  networkRequirements: [],
};

export function createLocalDatetimeHandler(): ToolHandler {
  return {
    manifest: LOCAL_DATETIME_MANIFEST,
    async execute(_args: Record<string, unknown>, _context: ToolExecutionContext): Promise<unknown> {
      const now = new Date();

      const year = now.getFullYear();
      const month = String(now.getMonth() + 1).padStart(2, '0');
      const day = String(now.getDate()).padStart(2, '0');
      const date = `${year}-${month}-${day}`;

      const hours = String(now.getHours()).padStart(2, '0');
      const minutes = String(now.getMinutes()).padStart(2, '0');
      const seconds = String(now.getSeconds()).padStart(2, '0');
      const time = `${hours}:${minutes}:${seconds}`;

      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;

      return {
        date,
        time,
        timezone,
        iso: now.toISOString(),
        dayOfWeek: DAYS[now.getDay()],
        timestamp: now.getTime(),
      };
    },
  };
}
