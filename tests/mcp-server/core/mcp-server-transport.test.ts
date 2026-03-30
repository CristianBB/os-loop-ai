import { describe, it, expect, beforeEach } from 'vitest';
import { createMessageChannelTransport } from '@/lib/mcp-server/core/mcp-server-transport';
import type { McpJsonRpcRequest, McpJsonRpcResponse } from '@/lib/mcp-server/core/mcp-server-types';

describe('createMessageChannelTransport', () => {
  let port1: MessagePort;
  let port2: MessagePort;

  beforeEach(() => {
    const channel = new MessageChannel();
    port1 = channel.port1;
    port2 = channel.port2;
  });

  it('receives messages posted to the port', async () => {
    const transport = createMessageChannelTransport(port1);
    const received: McpJsonRpcRequest[] = [];

    transport.onMessage((msg) => received.push(msg));

    const request: McpJsonRpcRequest = {
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/list',
    };

    port2.postMessage(request);

    // MessagePort dispatches asynchronously
    await new Promise((r) => setTimeout(r, 10));

    expect(received).toHaveLength(1);
    expect(received[0].method).toBe('tools/list');
  });

  it('sends responses through the port', async () => {
    const transport = createMessageChannelTransport(port1);
    const received: McpJsonRpcResponse[] = [];

    port2.onmessage = (event: MessageEvent) => {
      received.push(event.data as McpJsonRpcResponse);
    };

    const response: McpJsonRpcResponse = {
      jsonrpc: '2.0',
      id: 1,
      result: { tools: [] },
    };

    transport.send(response);

    await new Promise((r) => setTimeout(r, 10));

    expect(received).toHaveLength(1);
    expect(received[0]).toEqual(response);
  });

  it('ignores non-JSON-RPC messages', async () => {
    const transport = createMessageChannelTransport(port1);
    const received: McpJsonRpcRequest[] = [];

    transport.onMessage((msg) => received.push(msg));

    // Not a valid JSON-RPC message
    port2.postMessage({ type: 'random', data: 123 });
    port2.postMessage('just a string');
    port2.postMessage(null);

    await new Promise((r) => setTimeout(r, 10));

    expect(received).toHaveLength(0);
  });

  it('close() stops receiving messages', async () => {
    const transport = createMessageChannelTransport(port1);
    const received: McpJsonRpcRequest[] = [];

    transport.onMessage((msg) => received.push(msg));
    transport.close();

    port2.postMessage({ jsonrpc: '2.0', id: 1, method: 'tools/list' });

    await new Promise((r) => setTimeout(r, 10));

    expect(received).toHaveLength(0);
  });
});
