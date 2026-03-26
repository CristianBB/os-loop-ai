import { describe, it, expect, vi } from 'vitest';
import type { RuntimeEventOf, UUIDv7, IsoDateString } from '@/types';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';

describe('mcp.server_addition_requested event', () => {
  let idCounter = 0;
  const idGen = () => `01942e8f-0000-7000-8000-${String(++idCounter).padStart(12, '0')}` as UUIDv7;
  const tsGen = () => '2025-03-01T00:00:00.000Z' as IsoDateString;

  function makeBus() {
    return createRuntimeEventBus({ idGen, tsGen });
  }

  it('emits and receives mcp.server_addition_requested event', () => {
    const bus = makeBus();
    const handler = vi.fn();

    bus.subscribe('mcp.server_addition_requested', handler);

    const event: RuntimeEventOf<'mcp.server_addition_requested'> = {
      eventId: idGen(),
      runId: idGen(),
      timestamp: tsGen(),
      type: 'mcp.server_addition_requested',
      payload: {
        proposedName: 'github',
        proposedUrl: 'http://localhost:3100/mcp',
        proposedTransportType: 'streamable-http',
        reason: 'User needs GitHub integration',
      },
    };

    bus.emit(event);

    expect(handler).toHaveBeenCalledOnce();
    expect(handler).toHaveBeenCalledWith(event);
    expect(handler.mock.calls[0][0].payload.proposedName).toBe('github');
    expect(handler.mock.calls[0][0].payload.proposedUrl).toBe('http://localhost:3100/mcp');
    expect(handler.mock.calls[0][0].payload.proposedTransportType).toBe('streamable-http');
    expect(handler.mock.calls[0][0].payload.reason).toBe('User needs GitHub integration');
  });

  it('subscribeAll receives the event', () => {
    const bus = makeBus();
    const handler = vi.fn();

    bus.subscribeAll(handler);

    bus.emit({
      eventId: idGen(),
      runId: idGen(),
      timestamp: tsGen(),
      type: 'mcp.server_addition_requested',
      payload: {
        proposedName: 'test',
        proposedUrl: 'http://localhost:9999',
        proposedTransportType: 'sse',
        reason: 'testing',
      },
    });

    expect(handler).toHaveBeenCalledOnce();
    expect(handler.mock.calls[0][0].type).toBe('mcp.server_addition_requested');
  });

  it('unsubscribe stops receiving events', () => {
    const bus = makeBus();
    const handler = vi.fn();

    const unsubscribe = bus.subscribe('mcp.server_addition_requested', handler);
    unsubscribe();

    bus.emit({
      eventId: idGen(),
      runId: idGen(),
      timestamp: tsGen(),
      type: 'mcp.server_addition_requested',
      payload: {
        proposedName: 'test',
        proposedUrl: 'http://localhost:9999',
        proposedTransportType: 'sse',
        reason: 'testing',
      },
    });

    expect(handler).not.toHaveBeenCalled();
  });
});
