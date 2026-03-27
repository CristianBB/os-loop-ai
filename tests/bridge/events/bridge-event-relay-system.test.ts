import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createBridgeEventRelay } from '@/lib/bridge/events/bridge-event-relay';
import type { BridgeEventSource } from '@/lib/bridge/events/bridge-event-source';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { UUIDv7, IsoDateString, RuntimeEvent } from '@/types';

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

describe('bridge-event-relay system events', () => {
  let eventSource: ReturnType<typeof makeMockEventSource>;
  let eventBus: RuntimeEventBus;
  let emittedEvents: RuntimeEvent[];

  beforeEach(() => {
    idCounter = 0;
    eventSource = makeMockEventSource();
    const idGen = makeIdGen();
    const tsGen = makeTsGen();
    eventBus = createRuntimeEventBus({ idGen, tsGen });
    emittedEvents = [];
    eventBus.subscribeAll((event) => {
      emittedEvents.push(event);
    });
  });

  function createAndStartRelay() {
    const relay = createBridgeEventRelay({
      eventSource,
      runtimeEventBus: eventBus,
      idGen: makeIdGen(),
      tsGen: makeTsGen(),
    });
    relay.start();
    return relay;
  }

  // --- Tool events ---

  it('relays system.tool.inventory.updated', () => {
    const relay = createAndStartRelay();

    eventSource.trigger('system.tool.inventory.updated', {
      tools: [{ id: 'git', displayName: 'Git', status: 'installed', version: '2.43.0', path: '/usr/bin/git', source: 'path' }],
    });

    const events = emittedEvents.filter(e => e.type === 'system.tool.inventory.updated');
    expect(events).toHaveLength(1);
    expect(events[0].payload.tools).toHaveLength(1);
    expect(events[0].payload.tools[0].id).toBe('git');

    relay.stop();
  });

  it('relays system.tool.install.started', () => {
    const relay = createAndStartRelay();

    eventSource.trigger('system.tool.install.started', {
      runId: 'run-001',
      toolId: 'ripgrep',
      displayName: 'ripgrep',
    });

    const events = emittedEvents.filter(e => e.type === 'system.tool.install.started');
    expect(events).toHaveLength(1);
    expect(events[0].payload).toEqual({
      runId: 'run-001',
      toolId: 'ripgrep',
      displayName: 'ripgrep',
    });

    relay.stop();
  });

  it('relays system.tool.install.progress', () => {
    const relay = createAndStartRelay();

    eventSource.trigger('system.tool.install.progress', {
      runId: 'run-001',
      toolId: 'ripgrep',
      progress: 0.5,
      message: 'Downloading...',
    });

    const events = emittedEvents.filter(e => e.type === 'system.tool.install.progress');
    expect(events).toHaveLength(1);
    expect(events[0].payload.progress).toBe(0.5);

    relay.stop();
  });

  it('relays system.tool.install.completed', () => {
    const relay = createAndStartRelay();

    eventSource.trigger('system.tool.install.completed', {
      runId: 'run-001',
      toolId: 'ripgrep',
      displayName: 'ripgrep',
      version: '14.0.0',
    });

    const events = emittedEvents.filter(e => e.type === 'system.tool.install.completed');
    expect(events).toHaveLength(1);
    expect(events[0].payload.version).toBe('14.0.0');

    relay.stop();
  });

  it('relays system.tool.install.failed', () => {
    const relay = createAndStartRelay();

    eventSource.trigger('system.tool.install.failed', {
      runId: 'run-001',
      toolId: 'ripgrep',
      error: 'Package not found',
    });

    const events = emittedEvents.filter(e => e.type === 'system.tool.install.failed');
    expect(events).toHaveLength(1);
    expect(events[0].payload.error).toBe('Package not found');

    relay.stop();
  });

  // --- Command events ---

  it('relays system.command.started', () => {
    const relay = createAndStartRelay();

    eventSource.trigger('system.command.started', {
      runId: 'run-002',
      command: 'ls',
      args: ['-la'],
    });

    const events = emittedEvents.filter(e => e.type === 'system.command.started');
    expect(events).toHaveLength(1);
    expect(events[0].payload.command).toBe('ls');
    expect(events[0].payload.args).toEqual(['-la']);

    relay.stop();
  });

  it('relays system.command.stdout', () => {
    const relay = createAndStartRelay();

    eventSource.trigger('system.command.stdout', {
      runId: 'run-002',
      chunk: 'file1.txt\nfile2.txt\n',
    });

    const events = emittedEvents.filter(e => e.type === 'system.command.stdout');
    expect(events).toHaveLength(1);
    expect(events[0].payload.chunk).toContain('file1.txt');

    relay.stop();
  });

  it('relays system.command.stderr', () => {
    const relay = createAndStartRelay();

    eventSource.trigger('system.command.stderr', {
      runId: 'run-002',
      chunk: 'warning: something\n',
    });

    const events = emittedEvents.filter(e => e.type === 'system.command.stderr');
    expect(events).toHaveLength(1);
    expect(events[0].payload.chunk).toContain('warning');

    relay.stop();
  });

  it('relays system.command.completed', () => {
    const relay = createAndStartRelay();

    eventSource.trigger('system.command.completed', {
      runId: 'run-002',
      exitCode: 0,
    });

    const events = emittedEvents.filter(e => e.type === 'system.command.completed');
    expect(events).toHaveLength(1);
    expect(events[0].payload.exitCode).toBe(0);

    relay.stop();
  });

  it('relays system.command.failed', () => {
    const relay = createAndStartRelay();

    eventSource.trigger('system.command.failed', {
      runId: 'run-002',
      error: 'Command timed out',
      exitCode: null,
    });

    const events = emittedEvents.filter(e => e.type === 'system.command.failed');
    expect(events).toHaveLength(1);
    expect(events[0].payload.error).toBe('Command timed out');

    relay.stop();
  });

  it('relays system.command.terminated', () => {
    const relay = createAndStartRelay();

    eventSource.trigger('system.command.terminated', {
      runId: 'run-002',
    });

    const events = emittedEvents.filter(e => e.type === 'system.command.terminated');
    expect(events).toHaveLength(1);
    expect(events[0].payload.runId).toBe('run-002');

    relay.stop();
  });

  // --- Stop cleans up ---

  it('stop removes all system event handlers', () => {
    const relay = createAndStartRelay();
    relay.stop();

    eventSource.trigger('system.command.started', {
      runId: 'run-003',
      command: 'echo',
      args: [],
    });

    const events = emittedEvents.filter(e => e.type === 'system.command.started');
    expect(events).toHaveLength(0);
  });
});
