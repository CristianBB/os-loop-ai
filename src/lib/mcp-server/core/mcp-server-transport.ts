import type { McpServerTransport, McpJsonRpcRequest, McpJsonRpcResponse } from './mcp-server-types';

function isValidJsonRpcRequest(data: unknown): data is McpJsonRpcRequest {
  if (data === null || typeof data !== 'object') return false;
  const obj = data as Record<string, unknown>;
  return obj.jsonrpc === '2.0' && ('id' in obj) && typeof obj.method === 'string';
}

export function createMessageChannelTransport(port: MessagePort): McpServerTransport {
  let messageHandler: ((message: McpJsonRpcRequest) => void) | null = null;

  function onPortMessage(event: MessageEvent): void {
    if (messageHandler && isValidJsonRpcRequest(event.data)) {
      messageHandler(event.data);
    }
  }

  port.addEventListener('message', onPortMessage);
  port.start();

  return {
    onMessage(handler) {
      messageHandler = handler;
    },
    send(message: McpJsonRpcResponse) {
      port.postMessage(message);
    },
    close() {
      messageHandler = null;
      port.removeEventListener('message', onPortMessage);
      port.close();
    },
  };
}

export function createBroadcastChannelTransport(channelName: string): McpServerTransport {
  const channel = new BroadcastChannel(channelName);
  let messageHandler: ((message: McpJsonRpcRequest) => void) | null = null;

  channel.onmessage = (event: MessageEvent) => {
    if (messageHandler && isValidJsonRpcRequest(event.data)) {
      messageHandler(event.data);
    }
  };

  return {
    onMessage(handler) {
      messageHandler = handler;
    },
    send(message: McpJsonRpcResponse) {
      channel.postMessage(message);
    },
    close() {
      messageHandler = null;
      channel.close();
    },
  };
}
