import { describe, it, expect } from 'vitest';
import { createBridgeGetDownloadLinkHandler } from '@/lib/tools/handlers/runtime/bridge-get-download-link';
import type { ToolExecutionContext } from '@/lib/tools/tool-handler';
import type { UUIDv7 } from '@/types';

const ctx: ToolExecutionContext = {
  runId: '01942e8f-0000-7000-8000-000000000001' as UUIDv7,
  executionId: '01942e8f-0000-7000-8000-000000000003' as UUIDv7,
};

describe('bridge-get-download-link', () => {
  it('returns download URL and platform for macOS', async () => {
    const handler = createBridgeGetDownloadLinkHandler({
      getDownloadUrl: () => 'https://download.osloop.ai/bridge/macos',
      getPlatform: () => 'macos',
    });

    const result = await handler.execute({}, ctx);

    expect(result).toEqual({
      url: 'https://download.osloop.ai/bridge/macos',
      platform: 'macos',
    });
  });

  it('returns null when platform is unknown', async () => {
    const handler = createBridgeGetDownloadLinkHandler({
      getDownloadUrl: () => null,
      getPlatform: () => null,
    });

    const result = await handler.execute({}, ctx);

    expect(result).toEqual({ url: null, platform: null });
  });
});
