import type {
  RuntimeEventType,
  RuntimeEventOf,
  RuntimeEvent,
  RuntimeEventLogRecord,
  UUIDv7,
  IsoDateString,
} from '@/types';
import type { RuntimeEventLogRepository } from '@/lib/db/repositories/interfaces';

export interface RuntimeEventBus {
  subscribe<T extends RuntimeEventType>(
    type: T,
    callback: (event: RuntimeEventOf<T>) => void,
  ): () => void;

  subscribeAll(callback: (event: RuntimeEvent) => void): () => void;

  emit<T extends RuntimeEventType>(event: RuntimeEventOf<T>): void;
}

export interface RuntimeEventBusDeps {
  eventLogRepo?: RuntimeEventLogRepository;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
}

export function createRuntimeEventBus(deps: RuntimeEventBusDeps): RuntimeEventBus {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const typedSubscribers = new Map<RuntimeEventType, Set<(event: any) => void>>();
  const allSubscribers = new Set<(event: RuntimeEvent) => void>();

  function subscribe<T extends RuntimeEventType>(
    type: T,
    callback: (event: RuntimeEventOf<T>) => void,
  ): () => void {
    let set = typedSubscribers.get(type);
    if (!set) {
      set = new Set();
      typedSubscribers.set(type, set);
    }
    set.add(callback);
    return () => {
      set!.delete(callback);
    };
  }

  function subscribeAll(callback: (event: RuntimeEvent) => void): () => void {
    allSubscribers.add(callback);
    return () => {
      allSubscribers.delete(callback);
    };
  }

  function emit<T extends RuntimeEventType>(event: RuntimeEventOf<T>): void {
    const set = typedSubscribers.get(event.type);
    if (set) {
      for (const cb of set) {
        cb(event);
      }
    }
    for (const cb of allSubscribers) {
      cb(event as RuntimeEvent);
    }

    if (deps.eventLogRepo) {
      const record: RuntimeEventLogRecord = {
        id: deps.idGen(),
        eventId: event.eventId,
        runId: event.runId,
        type: event.type,
        timestamp: event.timestamp,
        payload: event.payload as Record<string, unknown>,
        persistedAt: deps.tsGen(),
      };
      void deps.eventLogRepo.put(record);
    }
  }

  return { subscribe, subscribeAll, emit };
}
