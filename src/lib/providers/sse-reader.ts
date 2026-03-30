export interface SseEvent {
  event?: string;
  data: string;
  id?: string;
}

export async function* readSseStream(
  body: ReadableStream<Uint8Array>,
): AsyncGenerator<SseEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });

      const events = splitSseEvents(buffer);
      buffer = events.remainder;

      for (const raw of events.complete) {
        const parsed = parseSseBlock(raw);
        if (parsed) yield parsed;
      }
    }

    // Flush any remaining buffer
    buffer += decoder.decode();
    if (buffer.trim()) {
      const parsed = parseSseBlock(buffer);
      if (parsed) yield parsed;
    }
  } finally {
    reader.releaseLock();
  }
}

function splitSseEvents(buffer: string): {
  complete: string[];
  remainder: string;
} {
  const complete: string[] = [];
  let rest = buffer;

  while (true) {
    const idx = rest.indexOf('\n\n');
    if (idx === -1) break;
    const block = rest.slice(0, idx);
    rest = rest.slice(idx + 2);
    if (block.trim()) {
      complete.push(block);
    }
  }

  return { complete, remainder: rest };
}

function parseSseBlock(block: string): SseEvent | null {
  const lines = block.split('\n');
  let event: string | undefined;
  let id: string | undefined;
  const dataLines: string[] = [];

  for (const line of lines) {
    if (line.startsWith('data: ')) {
      const value = line.slice(6);
      if (value === '[DONE]') continue;
      dataLines.push(value);
    } else if (line.startsWith('data:')) {
      const value = line.slice(5);
      if (value === '[DONE]') continue;
      dataLines.push(value);
    } else if (line.startsWith('event: ')) {
      event = line.slice(7);
    } else if (line.startsWith('event:')) {
      event = line.slice(6);
    } else if (line.startsWith('id: ')) {
      id = line.slice(4);
    } else if (line.startsWith('id:')) {
      id = line.slice(3);
    }
  }

  if (dataLines.length === 0) return null;

  return {
    event,
    data: dataLines.join('\n'),
    id,
  };
}
