import { describe, it, expect } from 'vitest';
import { readSseStream } from '@/lib/providers/sse-reader';
import { makeSseStream, sseEvent } from './provider-test-helpers';

async function collectEvents(stream: ReadableStream<Uint8Array>) {
  const events: Array<{ event?: string; data: string }> = [];
  for await (const evt of readSseStream(stream)) {
    events.push(evt);
  }
  return events;
}

describe('readSseStream', () => {
  it('parses single SSE event with data field', async () => {
    const stream = makeSseStream([sseEvent('{"text":"hello"}')]);
    const events = await collectEvents(stream);
    expect(events).toHaveLength(1);
    expect(events[0].data).toBe('{"text":"hello"}');
  });

  it('parses multiple SSE events', async () => {
    const stream = makeSseStream([
      sseEvent('{"n":1}') + sseEvent('{"n":2}') + sseEvent('{"n":3}'),
    ]);
    const events = await collectEvents(stream);
    expect(events).toHaveLength(3);
    expect(events[0].data).toBe('{"n":1}');
    expect(events[1].data).toBe('{"n":2}');
    expect(events[2].data).toBe('{"n":3}');
  });

  it('handles data split across multiple chunks', async () => {
    const full = sseEvent('{"split":"test"}');
    const mid = Math.floor(full.length / 2);
    const stream = makeSseStream([full.slice(0, mid), full.slice(mid)]);
    const events = await collectEvents(stream);
    expect(events).toHaveLength(1);
    expect(events[0].data).toBe('{"split":"test"}');
  });

  it('skips [DONE] data lines', async () => {
    const stream = makeSseStream([
      sseEvent('{"text":"ok"}') + 'data: [DONE]\n\n',
    ]);
    const events = await collectEvents(stream);
    expect(events).toHaveLength(1);
    expect(events[0].data).toBe('{"text":"ok"}');
  });

  it('parses event type field', async () => {
    const stream = makeSseStream([
      'event: content_block_delta\ndata: {"delta":"x"}\n\n',
    ]);
    const events = await collectEvents(stream);
    expect(events).toHaveLength(1);
    expect(events[0].event).toBe('content_block_delta');
    expect(events[0].data).toBe('{"delta":"x"}');
  });

  it('handles empty lines between events', async () => {
    const stream = makeSseStream([
      sseEvent('{"a":1}') + '\n' + sseEvent('{"b":2}'),
    ]);
    const events = await collectEvents(stream);
    expect(events).toHaveLength(2);
  });

  it('handles multi-line data fields', async () => {
    const stream = makeSseStream(['data: line1\ndata: line2\n\n']);
    const events = await collectEvents(stream);
    expect(events).toHaveLength(1);
    expect(events[0].data).toBe('line1\nline2');
  });
});
