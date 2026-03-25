import type { SkillHostLog, UUIDv7 } from '@/types';

export interface HostLogDeps {
  skillId: UUIDv7;
}

export function createHostLog(deps: HostLogDeps): SkillHostLog {
  const prefix = `[skill:${deps.skillId}]`;

  return {
    debug(message: string, data?: Record<string, unknown>): void {
      if (data) {
        console.debug(prefix, message, data);
      } else {
        console.debug(prefix, message);
      }
    },
    info(message: string, data?: Record<string, unknown>): void {
      if (data) {
        console.info(prefix, message, data);
      } else {
        console.info(prefix, message);
      }
    },
    warn(message: string, data?: Record<string, unknown>): void {
      if (data) {
        console.warn(prefix, message, data);
      } else {
        console.warn(prefix, message);
      }
    },
    error(message: string, data?: Record<string, unknown>): void {
      if (data) {
        console.error(prefix, message, data);
      } else {
        console.error(prefix, message);
      }
    },
  };
}
