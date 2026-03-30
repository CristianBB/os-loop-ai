import { describe, it, expect } from 'vitest';
import {
  createControlledHttpFetchHandler,
  createControlledHttpFetchManifest,
} from '@/lib/tools/handlers/controlled-http-fetch';
import { validateManifest } from '@/lib/tools/validate-manifest';
import { validateAgainstSchema } from '@/lib/tools/validate-schema';
import type { UUIDv7 } from '@/types';

const context = {
  runId: '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7,
  executionId: '01942e8f-8e3a-7000-8000-000000000002' as UUIDv7,
  policySet: null,
};

const allowedDomains = [
  { urlPattern: 'https://api.example.com/*', description: 'Example API' },
  { urlPattern: 'https://*.github.com/*', description: 'GitHub' },
];

function createStubFetch(body: string, status = 200, contentType = 'application/json') {
  return async (_url: string | URL | Request, _init?: RequestInit) => {
    return new Response(body, {
      status,
      statusText: status === 200 ? 'OK' : 'Error',
      headers: { 'content-type': contentType },
    });
  };
}

describe('controlled_http_fetch tool', () => {
  it('has a valid manifest', () => {
    const manifest = createControlledHttpFetchManifest(allowedDomains);
    const result = validateManifest(manifest);
    expect(result.valid).toBe(true);
  });

  it('declares network permission', () => {
    const manifest = createControlledHttpFetchManifest(allowedDomains);
    expect(manifest.permissions).toContainEqual(
      expect.objectContaining({ type: 'network' }),
    );
  });

  it('populates networkRequirements from allowedDomains', () => {
    const manifest = createControlledHttpFetchManifest(allowedDomains);
    expect(manifest.networkRequirements).toHaveLength(2);
    expect(manifest.networkRequirements[0].methods).toEqual(['GET']);
  });

  it('fetches successfully from an allowed domain', async () => {
    const manifest = createControlledHttpFetchManifest(allowedDomains);
    const handler = createControlledHttpFetchHandler(
      { fetch: createStubFetch('{"data": 1}') as typeof globalThis.fetch },
      manifest,
    );

    const result = (await handler.execute({ url: 'https://api.example.com/data' }, context)) as Record<
      string,
      unknown
    >;

    expect(result.status).toBe(200);
    expect(result.statusText).toBe('OK');
    expect(result.contentType).toBe('application/json');
    expect(result.body).toBe('{"data": 1}');
    expect(result.truncated).toBe(false);
  });

  it('rejects requests to disallowed domains', async () => {
    const manifest = createControlledHttpFetchManifest(allowedDomains);
    const handler = createControlledHttpFetchHandler(
      { fetch: createStubFetch('stolen') as typeof globalThis.fetch },
      manifest,
    );

    await expect(handler.execute({ url: 'https://evil.com/data' }, context)).rejects.toThrow(
      /not allowed/i,
    );
  });

  it('truncates body exceeding maxBodyBytes', async () => {
    const bigBody = 'x'.repeat(200);
    const manifest = createControlledHttpFetchManifest(allowedDomains);
    const handler = createControlledHttpFetchHandler(
      { fetch: createStubFetch(bigBody) as typeof globalThis.fetch, maxBodyBytes: 100 },
      manifest,
    );

    const result = (await handler.execute({ url: 'https://api.example.com/big' }, context)) as Record<
      string,
      unknown
    >;

    expect((result.body as string).length).toBe(100);
    expect(result.truncated).toBe(true);
    expect(result.byteLength).toBe(200);
  });

  it('passes custom headers through', async () => {
    let capturedInit: RequestInit | undefined;
    const stubFetch = async (_url: string | URL | Request, init?: RequestInit) => {
      capturedInit = init;
      return new Response('ok', { status: 200, headers: { 'content-type': 'text/plain' } });
    };

    const manifest = createControlledHttpFetchManifest(allowedDomains);
    const handler = createControlledHttpFetchHandler(
      { fetch: stubFetch as typeof globalThis.fetch },
      manifest,
    );

    await handler.execute(
      { url: 'https://api.example.com/data', headers: { Authorization: 'Bearer abc' } },
      context,
    );

    expect(capturedInit?.headers).toEqual(
      expect.objectContaining({ Authorization: 'Bearer abc' }),
    );
  });

  it('handles fetch errors gracefully', async () => {
    const failFetch = async () => {
      throw new Error('Network unreachable');
    };

    const manifest = createControlledHttpFetchManifest(allowedDomains);
    const handler = createControlledHttpFetchHandler(
      { fetch: failFetch as unknown as typeof globalThis.fetch },
      manifest,
    );

    await expect(
      handler.execute({ url: 'https://api.example.com/data' }, context),
    ).rejects.toThrow(/network unreachable/i);
  });

  it('output validates against its own outputSchema on success', async () => {
    const manifest = createControlledHttpFetchManifest(allowedDomains);
    const handler = createControlledHttpFetchHandler(
      { fetch: createStubFetch('hello') as typeof globalThis.fetch },
      manifest,
    );

    const result = await handler.execute({ url: 'https://api.example.com/data' }, context);
    const validation = validateAgainstSchema(result, manifest.outputSchema);
    expect(validation.valid).toBe(true);
  });
});
