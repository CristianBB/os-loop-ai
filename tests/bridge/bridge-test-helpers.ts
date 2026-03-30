/**
 * Shared test factories and mocks for bridge tests.
 */

import type {
  BridgeHealthResponse,
  BridgeHandshakeResponse,
  BridgeSessionInfo,
  BridgeCapabilityName,
  BridgePlatform,
  BridgeSystemInfoResponse,
  BridgeSystemToolEntry,
  BridgeCommandRunSummary,
  BridgeToolRecipe,
  BridgeToolRecipeResolveSuccess,
  BridgeToolRecipeResolveFailure,
} from '@/lib/bridge/contracts';

// --- Branded type helpers ---

export function bridgeTimestamp(iso?: string): string {
  return iso ?? '2026-03-26T12:00:00.000Z';
}

// --- Factory: health response ---

export function makeBridgeHealthResponse(
  overrides?: Partial<BridgeHealthResponse>,
): BridgeHealthResponse {
  return {
    protocolVersion: 'osloop.bridge.v1',
    bridgeVersion: '1.0.0',
    status: 'available',
    instanceId: 'bridge-instance-001',
    discoveryPort: 47832,
    capabilities: ['mcp_proxy', 'filesystem', 'awake', 'system_info', 'system_tools', 'tool_install_recipes', 'health', 'version'],
    os: { platform: 'macos', arch: 'arm64' },
    ...overrides,
  };
}

// --- Factory: session info ---

export function makeBridgeSessionInfo(
  overrides?: Partial<BridgeSessionInfo>,
): BridgeSessionInfo {
  // Default expiry 1 hour from now — safe with both real and fake timers
  const expiresAt = overrides?.expiresAt ?? new Date(Date.now() + 3_600_000).toISOString();
  return {
    token: 'test-session-token-abc123',
    expiresAt,
    wsUrl: 'ws://127.0.0.1:47832/ws/v1/events?sessionToken=test-session-token-abc123',
    httpBaseUrl: 'http://127.0.0.1:47832/api/v1',
    ...overrides,
  };
}

// --- Factory: handshake response ---

export function makeBridgeHandshakeResponse(
  overrides?: Partial<BridgeHandshakeResponse>,
): BridgeHandshakeResponse {
  return {
    protocolVersion: 'osloop.bridge.v1',
    bridgeVersion: '1.0.0',
    instanceId: 'bridge-instance-001',
    discoveryPort: 47832,
    session: makeBridgeSessionInfo(),
    capabilities: ['mcp_proxy', 'filesystem', 'awake', 'system_info', 'system_tools', 'tool_install_recipes', 'health', 'version'],
    os: { platform: 'macos', arch: 'arm64' },
    ...overrides,
  };
}

// --- Mock fetch ---

export type FetchHandler = (url: string, init?: RequestInit) => Promise<Response>;

export function createMockFetch(
  handlers: Map<string, { status: number; body: unknown }>,
): FetchHandler {
  return async (url: string, init?: RequestInit): Promise<Response> => {
    // Match by URL path (strip host)
    const urlObj = new URL(url, 'http://127.0.0.1');
    const path = urlObj.pathname + urlObj.search;

    for (const [pattern, response] of handlers.entries()) {
      if (url.includes(pattern) || path.includes(pattern)) {
        return new Response(JSON.stringify(response.body), {
          status: response.status,
          headers: { 'Content-Type': 'application/json' },
        });
      }
    }

    // Default: connection refused
    throw new TypeError('Failed to fetch');
  };
}

// --- Mock WebSocket ---

export class MockWebSocket {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSING = 2;
  static CLOSED = 3;

  readonly url: string;
  readyState: number = MockWebSocket.CONNECTING;

  onopen: ((ev: Event) => void) | null = null;
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onclose: ((ev: CloseEvent) => void) | null = null;
  onerror: ((ev: Event) => void) | null = null;

  private _sentMessages: string[] = [];

  constructor(url: string) {
    this.url = url;
  }

  send(data: string): void {
    this._sentMessages.push(data);
  }

  close(code?: number, reason?: string): void {
    this.readyState = MockWebSocket.CLOSED;
    if (this.onclose) {
      this.onclose(new CloseEvent('close', { code: code ?? 1000, reason: reason ?? '' }));
    }
  }

  // --- Test helpers ---

  simulateOpen(): void {
    this.readyState = MockWebSocket.OPEN;
    if (this.onopen) {
      this.onopen(new Event('open'));
    }
  }

  simulateMessage(data: unknown): void {
    if (this.onmessage) {
      this.onmessage(new MessageEvent('message', { data: JSON.stringify(data) }));
    }
  }

  simulateError(): void {
    if (this.onerror) {
      this.onerror(new Event('error'));
    }
  }

  simulateClose(code?: number, reason?: string): void {
    this.readyState = MockWebSocket.CLOSED;
    if (this.onclose) {
      this.onclose(new CloseEvent('close', { code: code ?? 1000, reason: reason ?? '' }));
    }
  }

  get sentMessages(): readonly string[] {
    return this._sentMessages;
  }
}

// --- Platform detection helper for tests ---

export function fakePlatform(platform: BridgePlatform): string {
  const map: Record<BridgePlatform, string> = {
    macos: 'MacIntel',
    windows: 'Win32',
    linux: 'Linux x86_64',
  };
  return map[platform];
}

// --- Factory: system info response ---

export function makeBridgeSystemInfoResponse(
  overrides?: Partial<BridgeSystemInfoResponse>,
): BridgeSystemInfoResponse {
  return {
    os: { platform: 'macos', arch: 'arm64', version: '14.2.1' },
    shell: { defaultShell: '/bin/zsh' },
    packageManagers: [
      { name: 'brew', available: true, path: '/opt/homebrew/bin/brew' },
      { name: 'npm', available: true, path: '/usr/local/bin/npm' },
    ],
    ...overrides,
  };
}

// --- Factory: system tool entry ---

export function makeBridgeSystemToolEntry(
  overrides?: Partial<BridgeSystemToolEntry>,
): BridgeSystemToolEntry {
  return {
    id: 'git',
    displayName: 'Git',
    status: 'installed',
    version: '2.43.0',
    path: '/usr/bin/git',
    source: 'path',
    ...overrides,
  };
}

// --- Factory: command run summary ---

export function makeBridgeCommandRunSummary(
  overrides?: Partial<BridgeCommandRunSummary>,
): BridgeCommandRunSummary {
  return {
    runId: 'run-001',
    kind: 'command',
    status: 'completed',
    startedAt: '2026-03-26T12:00:00.000Z',
    finishedAt: '2026-03-26T12:01:00.000Z',
    requestId: 'req-001',
    summary: { command: 'git status', toolId: null },
    ...overrides,
  };
}

// --- Factory: tool recipe ---

export function makeBridgeToolRecipe(
  overrides?: Partial<BridgeToolRecipe>,
): BridgeToolRecipe {
  return {
    toolId: 'ripgrep',
    displayName: 'ripgrep',
    supportedPlatforms: ['macos', 'linux'],
    supportedArchitectures: ['arm64', 'x86_64'],
    installMethods: [
      {
        kind: 'package_manager',
        packageManager: 'brew',
        commandTemplate: 'brew install ripgrep',
        versionStrategy: 'latest',
      },
      {
        kind: 'package_manager',
        packageManager: 'apt',
        commandTemplate: 'apt-get install -y ripgrep',
        versionStrategy: 'latest',
      },
    ],
    verify: { command: 'rg', args: ['--version'] },
    ...overrides,
  };
}

// --- Factory: tool recipe resolve success ---

export function makeBridgeToolRecipeResolveSuccess(
  overrides?: Partial<BridgeToolRecipeResolveSuccess>,
): BridgeToolRecipeResolveSuccess {
  return {
    resolved: true,
    recipe: {
      toolId: 'ripgrep',
      displayName: 'ripgrep',
      installMethod: {
        kind: 'package_manager',
        packageManager: 'brew',
        command: 'brew install ripgrep',
      },
      requestedVersion: null,
      verify: { command: 'rg', args: ['--version'] },
    },
    ...overrides,
  };
}

// --- Factory: tool recipe resolve failure ---

export function makeBridgeToolRecipeResolveFailure(
  overrides?: Partial<BridgeToolRecipeResolveFailure>,
): BridgeToolRecipeResolveFailure {
  return {
    resolved: false,
    reason: {
      code: 'tool_not_found',
      message: 'No recipe found for the requested tool',
    },
    ...overrides,
  };
}
