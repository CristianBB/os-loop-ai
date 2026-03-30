import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createBridgeEventRelay } from '@/lib/bridge/events/bridge-event-relay';
import type { BridgeEventSource } from '@/lib/bridge/events/bridge-event-source';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { UUIDv7, IsoDateString, RuntimeEvent } from '@/types';
import { createExecutionSecretTracker } from '@/lib/secrets';
import type { ExecutionSecretTracker } from '@/lib/secrets';

let idCounter = 0;
function makeIdGen(): () => UUIDv7 {
  return () => `01942e8f-0000-7000-8000-${String(++idCounter).padStart(12, '0')}` as UUIDv7;
}

function makeTsGen(): () => IsoDateString {
  let c = 0;
  return () => `2026-03-26T12:00:${String(c++).padStart(2, '0')}.000Z` as IsoDateString;
}

type EventHandler = (data: unknown) => void;

function makeMockEventSource(): BridgeEventSource & { trigger(event: string, data: unknown): void } {
  const handlers = new Map<string, EventHandler>();

  return {
    connect: vi.fn(),
    disconnect: vi.fn(),
    isConnected: vi.fn().mockReturnValue(true),
    onEvent: vi.fn((event: string, handler: EventHandler) => {
      handlers.set(event, handler);
      return () => handlers.delete(event);
    }),
    onAny: vi.fn(() => () => {}),
    trigger(event: string, data: unknown) {
      const handler = handlers.get(event);
      if (handler) handler(data);
    },
  };
}

describe('bridge-event-relay secret redaction', () => {
  let eventSource: ReturnType<typeof makeMockEventSource>;
  let eventBus: RuntimeEventBus;
  let emittedEvents: RuntimeEvent[];
  let tracker: ExecutionSecretTracker;

  beforeEach(() => {
    idCounter = 0;
    eventSource = makeMockEventSource();
    eventBus = createRuntimeEventBus({ idGen: makeIdGen(), tsGen: makeTsGen() });
    emittedEvents = [];
    eventBus.subscribeAll((event) => {
      emittedEvents.push(event);
    });
    tracker = createExecutionSecretTracker();
  });

  function createAndStartRelay() {
    const relay = createBridgeEventRelay({
      eventSource,
      runtimeEventBus: eventBus,
      idGen: makeIdGen(),
      tsGen: makeTsGen(),
      executionSecretTracker: tracker,
    });
    relay.start();
    return relay;
  }

  it('redacts stdout chunk containing a tracked secret', () => {
    tracker.registerSecrets('run-1', new Map([['tok', 'my-secret-key']]));
    createAndStartRelay();

    eventSource.trigger('system.command.stdout', { runId: 'run-1', chunk: 'output: my-secret-key\n' });

    expect(emittedEvents).toHaveLength(1);
    const payload = emittedEvents[0].payload as { chunk: string };
    expect(payload.chunk).toBe('output: __OSL_SECRET[tok]__\n');
  });

  it('redacts stderr chunk containing a tracked secret', () => {
    tracker.registerSecrets('run-1', new Map([['s', 'password123']]));
    createAndStartRelay();

    eventSource.trigger('system.command.stderr', { runId: 'run-1', chunk: 'error: password123 invalid' });

    expect(emittedEvents).toHaveLength(1);
    const payload = emittedEvents[0].payload as { chunk: string };
    expect(payload.chunk).toBe('error: __OSL_SECRET[s]__ invalid');
  });

  it('passes through stdout unchanged when no secrets tracked for runId', () => {
    createAndStartRelay();

    eventSource.trigger('system.command.stdout', { runId: 'run-2', chunk: 'safe output' });

    const payload = emittedEvents[0].payload as { chunk: string };
    expect(payload.chunk).toBe('safe output');
  });

  it('cleans up tracker on completed event', () => {
    tracker.registerSecrets('run-1', new Map([['s', 'v']]));
    createAndStartRelay();

    eventSource.trigger('system.command.completed', { runId: 'run-1', exitCode: 0 });

    expect(tracker.getRedactionContext('run-1')).toBeNull();
  });

  it('cleans up tracker on failed event', () => {
    tracker.registerSecrets('run-1', new Map([['s', 'v']]));
    createAndStartRelay();

    eventSource.trigger('system.command.failed', { runId: 'run-1', error: 'oops', exitCode: 1 });

    expect(tracker.getRedactionContext('run-1')).toBeNull();
  });

  it('cleans up tracker on terminated event', () => {
    tracker.registerSecrets('run-1', new Map([['s', 'v']]));
    createAndStartRelay();

    eventSource.trigger('system.command.terminated', { runId: 'run-1' });

    expect(tracker.getRedactionContext('run-1')).toBeNull();
  });
});

describe('bridge-event-relay command.started redaction', () => {
  let eventSource: ReturnType<typeof makeMockEventSource>;
  let eventBus: RuntimeEventBus;
  let emittedEvents: RuntimeEvent[];
  let tracker: ExecutionSecretTracker;

  beforeEach(() => {
    idCounter = 0;
    eventSource = makeMockEventSource();
    eventBus = createRuntimeEventBus({ idGen: makeIdGen(), tsGen: makeTsGen() });
    emittedEvents = [];
    eventBus.subscribeAll((event) => {
      emittedEvents.push(event);
    });
    tracker = createExecutionSecretTracker();
  });

  function createAndStartRelay() {
    const relay = createBridgeEventRelay({
      eventSource,
      runtimeEventBus: eventBus,
      idGen: makeIdGen(),
      tsGen: makeTsGen(),
      executionSecretTracker: tracker,
    });
    relay.start();
    return relay;
  }

  it('redacts command in system.command.started when it contains a tracked secret', () => {
    tracker.registerSecrets('run-1', new Map([['tok', 'my-secret-key']]));
    createAndStartRelay();

    eventSource.trigger('system.command.started', {
      runId: 'run-1',
      command: 'curl -H my-secret-key',
      args: ['--url', 'https://api.example.com'],
    });

    expect(emittedEvents).toHaveLength(1);
    const payload = emittedEvents[0].payload as { command: string; args: string[] };
    expect(payload.command).toBe('curl -H __OSL_SECRET[tok]__');
  });

  it('redacts args in system.command.started when they contain tracked secrets', () => {
    tracker.registerSecrets('run-1', new Map([['tok', 'real-token']]));
    createAndStartRelay();

    eventSource.trigger('system.command.started', {
      runId: 'run-1',
      command: 'curl',
      args: ['-H', 'Authorization: Bearer real-token'],
    });

    expect(emittedEvents).toHaveLength(1);
    const payload = emittedEvents[0].payload as { command: string; args: string[] };
    expect(payload.args).toEqual(['-H', 'Authorization: Bearer __OSL_SECRET[tok]__']);
  });

  it('passes through command.started unchanged when no secrets tracked', () => {
    createAndStartRelay();

    eventSource.trigger('system.command.started', {
      runId: 'run-1',
      command: 'echo',
      args: ['hello'],
    });

    expect(emittedEvents).toHaveLength(1);
    const payload = emittedEvents[0].payload as { command: string; args: string[] };
    expect(payload.command).toBe('echo');
    expect(payload.args).toEqual(['hello']);
  });
});

describe('bridge-event-relay permission.prompted redaction', () => {
  let eventSource: ReturnType<typeof makeMockEventSource>;
  let eventBus: RuntimeEventBus;
  let emittedEvents: RuntimeEvent[];
  let tracker: ExecutionSecretTracker;

  beforeEach(() => {
    idCounter = 0;
    eventSource = makeMockEventSource();
    eventBus = createRuntimeEventBus({ idGen: makeIdGen(), tsGen: makeTsGen() });
    emittedEvents = [];
    eventBus.subscribeAll((event) => {
      emittedEvents.push(event);
    });
    tracker = createExecutionSecretTracker();
  });

  function createAndStartRelay() {
    const relay = createBridgeEventRelay({
      eventSource,
      runtimeEventBus: eventBus,
      idGen: makeIdGen(),
      tsGen: makeTsGen(),
      executionSecretTracker: tracker,
    });
    relay.start();
    return relay;
  }

  it('redacts command in permission.prompted using all active secrets', () => {
    // Secrets registered under a different runId — uses getAllActiveSecrets
    tracker.registerSecrets('run-other', new Map([['key', 'secret-api-key']]));
    createAndStartRelay();

    eventSource.trigger('system.command.permission.prompted', {
      requestId: 'req-1',
      command: 'curl -H secret-api-key',
      args: [],
      reason: 'API call',
    });

    expect(emittedEvents).toHaveLength(1);
    const payload = emittedEvents[0].payload as { command: string; args: string[] };
    expect(payload.command).toBe('curl -H __OSL_SECRET[key]__');
  });

  it('redacts args in permission.prompted using all active secrets', () => {
    tracker.registerSecrets('run-other', new Map([['tok', 'real-token']]));
    createAndStartRelay();

    eventSource.trigger('system.command.permission.prompted', {
      requestId: 'req-1',
      command: 'curl',
      args: ['-H', 'Authorization: Bearer real-token'],
      reason: 'fetch data',
    });

    expect(emittedEvents).toHaveLength(1);
    const payload = emittedEvents[0].payload as { command: string; args: string[] };
    expect(payload.args).toEqual(['-H', 'Authorization: Bearer __OSL_SECRET[tok]__']);
  });

  it('passes through permission.prompted unchanged when no secrets tracked', () => {
    createAndStartRelay();

    eventSource.trigger('system.command.permission.prompted', {
      requestId: 'req-1',
      command: 'ls',
      args: ['-la'],
      reason: 'list files',
    });

    expect(emittedEvents).toHaveLength(1);
    const payload = emittedEvents[0].payload as { command: string; args: string[] };
    expect(payload.command).toBe('ls');
    expect(payload.args).toEqual(['-la']);
  });
});

describe('bridge-event-relay concurrent redaction isolation', () => {
  let eventSource: ReturnType<typeof makeMockEventSource>;
  let eventBus: RuntimeEventBus;
  let emittedEvents: RuntimeEvent[];
  let tracker: ExecutionSecretTracker;

  beforeEach(() => {
    idCounter = 0;
    eventSource = makeMockEventSource();
    eventBus = createRuntimeEventBus({ idGen: makeIdGen(), tsGen: makeTsGen() });
    emittedEvents = [];
    eventBus.subscribeAll((event) => {
      emittedEvents.push(event);
    });
    tracker = createExecutionSecretTracker();
  });

  function createAndStartRelay() {
    const relay = createBridgeEventRelay({
      eventSource,
      runtimeEventBus: eventBus,
      idGen: makeIdGen(),
      tsGen: makeTsGen(),
      executionSecretTracker: tracker,
    });
    relay.start();
    return relay;
  }

  it('does not cross-contaminate secrets between concurrent runs', () => {
    tracker.registerSecrets('run-A', new Map([['keyA', 'secret-A']]));
    tracker.registerSecrets('run-B', new Map([['keyB', 'secret-B']]));
    createAndStartRelay();

    // run-A stdout contains run-B's secret — should NOT be redacted (wrong runId context)
    eventSource.trigger('system.command.stdout', { runId: 'run-A', chunk: 'output: secret-B here' });

    const payloadA = emittedEvents[0].payload as { chunk: string };
    expect(payloadA.chunk).toBe('output: secret-B here');

    // run-B stdout contains run-A's secret — should NOT be redacted
    eventSource.trigger('system.command.stdout', { runId: 'run-B', chunk: 'output: secret-A here' });

    const payloadB = emittedEvents[1].payload as { chunk: string };
    expect(payloadB.chunk).toBe('output: secret-A here');
  });

  it('redacts each run only with its own secrets', () => {
    tracker.registerSecrets('run-A', new Map([['keyA', 'secret-A']]));
    tracker.registerSecrets('run-B', new Map([['keyB', 'secret-B']]));
    createAndStartRelay();

    eventSource.trigger('system.command.stdout', { runId: 'run-A', chunk: 'val=secret-A' });
    eventSource.trigger('system.command.stdout', { runId: 'run-B', chunk: 'val=secret-B' });

    const payloadA = emittedEvents[0].payload as { chunk: string };
    expect(payloadA.chunk).toBe('val=__OSL_SECRET[keyA]__');

    const payloadB = emittedEvents[1].payload as { chunk: string };
    expect(payloadB.chunk).toBe('val=__OSL_SECRET[keyB]__');
  });

  it('cleanup of one run does not affect other run redaction', () => {
    tracker.registerSecrets('run-A', new Map([['keyA', 'secret-A']]));
    tracker.registerSecrets('run-B', new Map([['keyB', 'secret-B']]));
    createAndStartRelay();

    // Complete run-A
    eventSource.trigger('system.command.completed', { runId: 'run-A', exitCode: 0 });

    // run-B should still redact its own secret
    eventSource.trigger('system.command.stdout', { runId: 'run-B', chunk: 'val=secret-B' });

    const stdoutEvent = emittedEvents.find(
      (e) => e.type === 'system.command.stdout' && (e.payload as { runId: string }).runId === 'run-B',
    );
    expect(stdoutEvent).toBeDefined();
    expect((stdoutEvent!.payload as { chunk: string }).chunk).toBe('val=__OSL_SECRET[keyB]__');
  });
});

describe('bridge-event-relay without tracker', () => {
  it('passes through events unchanged when no tracker provided', () => {
    idCounter = 0;
    const eventSource = makeMockEventSource();
    const eventBus = createRuntimeEventBus({ idGen: makeIdGen(), tsGen: makeTsGen() });
    const emittedEvents: RuntimeEvent[] = [];
    eventBus.subscribeAll((e) => emittedEvents.push(e));

    const relay = createBridgeEventRelay({
      eventSource,
      runtimeEventBus: eventBus,
      idGen: makeIdGen(),
      tsGen: makeTsGen(),
    });
    relay.start();

    eventSource.trigger('system.command.stdout', { runId: 'run-1', chunk: 'raw output' });

    const payload = emittedEvents[0].payload as { chunk: string };
    expect(payload.chunk).toBe('raw output');
  });
});
