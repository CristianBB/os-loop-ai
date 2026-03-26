import type { McpServerConfig } from '@/types';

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

  if (config.transportType === 'sse') {
    // Lazy import to allow mocking and tree-shaking
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { SSEClientTransport } = require('@modelcontextprotocol/sdk/client/sse.js');
    return new SSEClientTransport(new URL(config.url), {
      requestInit: { headers },
    }) as McpTransport;
  }

  // Default: streamable-http
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { StreamableHTTPClientTransport } = require('@modelcontextprotocol/sdk/client/streamableHttp.js');
  return new StreamableHTTPClientTransport(new URL(config.url), {
    requestInit: { headers },
  }) as McpTransport;
}
