import type { ToolManifest, UUIDv7 } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../tool-handler';
import { checkNetworkPolicy } from '../network-policy';

const DEFAULT_MAX_BODY_BYTES = 51200; // 50 KB

export interface ControlledHttpFetchDeps {
  fetch: typeof globalThis.fetch;
  maxBodyBytes?: number;
}

export function createControlledHttpFetchManifest(
  allowedDomains: Array<{ urlPattern: string; description: string }>,
): ToolManifest {
  return {
    id: '01942e8f-0000-7000-8000-000000000102' as UUIDv7,
    name: 'controlled_http_fetch',
    description:
      'Performs an outbound HTTP GET request to allowed domains. Enforces domain allowlist and returns structured response metadata with safely truncated body.',
    version: '1.0.0',
    inputSchema: {
      type: 'object',
      properties: {
        url: { type: 'string' },
        headers: { type: 'object' },
      },
      required: ['url'],
    },
    outputSchema: {
      type: 'object',
      properties: {
        status: { type: 'number' },
        statusText: { type: 'string' },
        contentType: { type: 'string' },
        body: { type: 'string' },
        truncated: { type: 'boolean' },
        byteLength: { type: 'number' },
      },
      required: ['status', 'statusText', 'contentType', 'body', 'truncated', 'byteLength'],
    },
    permissions: [
      { type: 'network', scope: 'http_fetch', description: 'Fetch HTTP resources via GET' },
    ],
    requiredBindings: [],
    networkRequirements: allowedDomains.map((d) => ({
      urlPattern: d.urlPattern,
      methods: ['GET'],
      description: d.description,
    })),
  };
}

export function createControlledHttpFetchHandler(
  deps: ControlledHttpFetchDeps,
  manifest: ToolManifest,
): ToolHandler {
  const maxBytes = deps.maxBodyBytes ?? DEFAULT_MAX_BODY_BYTES;

  return {
    manifest,
    async execute(args: Record<string, unknown>, _context: ToolExecutionContext): Promise<unknown> {
      const url = args.url as string;
      const headers = (args.headers as Record<string, string>) ?? {};

      const policyCheck = checkNetworkPolicy(url, 'GET', manifest.networkRequirements);
      if (!policyCheck.allowed) {
        throw new Error(`Network request not allowed: ${policyCheck.reason}`);
      }

      const response = await deps.fetch(url, {
        method: 'GET',
        headers,
      });

      const bodyText = await response.text();
      const truncated = bodyText.length > maxBytes;
      const body = truncated ? bodyText.slice(0, maxBytes) : bodyText;

      return {
        status: response.status,
        statusText: response.statusText,
        contentType: response.headers.get('content-type') ?? '',
        body,
        truncated,
        byteLength: bodyText.length,
      };
    },
  };
}
