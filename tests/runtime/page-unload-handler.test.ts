import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createPageUnloadHandler } from '@/lib/runtime/page-unload-handler';
import type { RunRuntimeManager, ActiveRunHandle } from '@/lib/runtime/run-runtime-manager';
import type { AgentRunRepository } from '@/lib/db/repositories/interfaces';
import type { IsoDateString, UUIDv7 } from '@/types';

const ts = '2026-03-28T12:00:00.000Z' as IsoDateString;

function makeHandle(overrides: Partial<ActiveRunHandle> = {}): ActiveRunHandle {
  return {
    runId: 'run-1' as UUIDv7,
    sessionId: 'sess-1' as UUIDv7,
    status: 'running',
    abortController: new AbortController(),
    eventBuffer: [],
    bufferEvictedCount: 0,
    pendingAssistantText: '',
    ...overrides,
  };
}

describe('PageUnloadHandler', () => {
  let mockRunManager: RunRuntimeManager;
  let mockRunRepo: AgentRunRepository;
  let putCalls: unknown[];

  beforeEach(() => {
    putCalls = [];
    mockRunManager = {
      getAllActiveRuns: vi.fn().mockReturnValue([]),
      startRun: vi.fn(),
      resumeRun: vi.fn(),
      retryRun: vi.fn(),
      getActiveRun: vi.fn(),
      getActiveRunById: vi.fn(),
      cancelRun: vi.fn(),
      subscribeToRunChanges: vi.fn(),
      replayBufferedEvents: vi.fn(),
      dispose: vi.fn(),
    };
    mockRunRepo = {
      get: vi.fn().mockResolvedValue({
        id: 'run-1',
        status: 'running',
        sessionId: 'sess-1',
        trigger: 'user_message',
        startedAt: ts,
        completedAt: null,
        toolCallsExecuted: 0,
        error: null,
        predecessorRunId: null,
        retriedFromRunId: null,
      }),
      put: vi.fn().mockImplementation((entity) => {
        putCalls.push(entity);
        return Promise.resolve(entity.id);
      }),
      getByStatus: vi.fn(),
      getBySessionId: vi.fn(),
    } as unknown as AgentRunRepository;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('installs and uninstalls pagehide listener', () => {
    const addSpy = vi.spyOn(globalThis, 'addEventListener');
    const removeSpy = vi.spyOn(globalThis, 'removeEventListener');

    const handler = createPageUnloadHandler({
      runManager: mockRunManager,
      runRepo: mockRunRepo,
      tsGen: () => ts,
    });

    handler.install();
    expect(addSpy).toHaveBeenCalledWith('pagehide', expect.any(Function));

    handler.uninstall();
    expect(removeSpy).toHaveBeenCalledWith('pagehide', expect.any(Function));
  });

  it('aborts active runs on pagehide', async () => {
    const handle = makeHandle();
    (mockRunManager.getAllActiveRuns as ReturnType<typeof vi.fn>).mockReturnValue([handle]);

    const handler = createPageUnloadHandler({
      runManager: mockRunManager,
      runRepo: mockRunRepo,
      tsGen: () => ts,
    });

    handler.install();

    // Simulate pagehide
    globalThis.dispatchEvent(new Event('pagehide'));

    expect(handle.abortController.signal.aborted).toBe(true);
    expect(mockRunRepo.get).toHaveBeenCalledWith('run-1');

    // Wait for async handler to settle
    await new Promise(resolve => setTimeout(resolve, 50));

    expect(mockRunRepo.put).toHaveBeenCalled();
    expect(putCalls[0]).toMatchObject({
      id: 'run-1',
      status: 'interrupted',
      error: 'Run interrupted by page unload',
    });

    handler.uninstall();
  });

  it('skips terminal runs', () => {
    const handle = makeHandle({ status: 'completed' });
    (mockRunManager.getAllActiveRuns as ReturnType<typeof vi.fn>).mockReturnValue([handle]);

    const handler = createPageUnloadHandler({
      runManager: mockRunManager,
      runRepo: mockRunRepo,
      tsGen: () => ts,
    });

    handler.install();
    globalThis.dispatchEvent(new Event('pagehide'));

    expect(handle.abortController.signal.aborted).toBe(false);
    expect(mockRunRepo.get).not.toHaveBeenCalled();

    handler.uninstall();
  });

  it('skips handles with empty runId', () => {
    const handle = makeHandle({ runId: '' as UUIDv7 });
    (mockRunManager.getAllActiveRuns as ReturnType<typeof vi.fn>).mockReturnValue([handle]);

    const handler = createPageUnloadHandler({
      runManager: mockRunManager,
      runRepo: mockRunRepo,
      tsGen: () => ts,
    });

    handler.install();
    globalThis.dispatchEvent(new Event('pagehide'));

    expect(mockRunRepo.get).not.toHaveBeenCalled();

    handler.uninstall();
  });
});
