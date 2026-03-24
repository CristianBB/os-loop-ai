import type { SkillHostEvents, UUIDv7, IsoDateString, RuntimeEventType, RuntimeEventOf } from '@/types';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';

export interface HostEventsDeps {
  eventBus: RuntimeEventBus;
  skillId: UUIDv7;
  runId: UUIDv7;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
}

function makeEvent<T extends RuntimeEventType>(
  deps: HostEventsDeps,
  type: T,
  payload: RuntimeEventOf<T>['payload'],
): RuntimeEventOf<T> {
  return {
    eventId: deps.idGen(),
    runId: deps.runId,
    timestamp: deps.tsGen(),
    type,
    payload,
  } as RuntimeEventOf<T>;
}

export function createHostEvents(deps: HostEventsDeps): SkillHostEvents {
  return {
    emitProgress(progress: number, message: string): void {
      deps.eventBus.emit(
        makeEvent(deps, 'skill.progress', {
          skillId: deps.skillId,
          progress,
          message,
        }),
      );
    },

    emitCustom(_eventType: string, _payload: Record<string, unknown>): void {
      // Custom events are emitted as skill.progress with the custom type encoded in the message
      deps.eventBus.emit(
        makeEvent(deps, 'skill.progress', {
          skillId: deps.skillId,
          progress: 0,
          message: `[custom:${_eventType}] ${JSON.stringify(_payload)}`,
        }),
      );
    },
  };
}
