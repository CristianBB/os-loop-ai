import type { McpServerConfig } from '@/types';
import { SSEClientTransport } from '@modelcontextprotocol/sdk/client/sse.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

export interface McpTransport {
  start(): Promise<void>;
  close(): Promise<void>;
}

export interface McpTransportFactoryDeps {
  resolvedHeaders: Record<string, string>;
}

export function createTransport(
  config: McpServerConfig,
  deps: McpTransportFactoryDeps,
): McpTransport {
  const headers: Record<string, string> = {
    ...config.headers,
    ...deps.resolvedHeaders,
  };

  const url = new URL(config.url);

  if (config.transportType === 'sse') {
    return new SSEClientTransport(url, {
      requestInit: { headers },
    }) as McpTransport;
  }

  // Default: streamable-http
  return new StreamableHTTPClientTransport(url, {
    requestInit: { headers },
  }) as McpTransport;
}
