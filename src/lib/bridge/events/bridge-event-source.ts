/**
 * Bridge WebSocket event source — receives typed events from the bridge.
 */

import type { BridgeWsEventType, BridgeWsEventEnvelope, BridgeWsEventPayloadMap } from '../contracts';

// --- Interface ---

export interface BridgeEventSource {
  connect(): void;
  disconnect(): void;
  onEvent<T extends BridgeWsEventType>(
    type: T,
    handler: (data: BridgeWsEventPayloadMap[T], timestamp: string) => void,
  ): () => void;
  onAny(
    handler: (envelope: BridgeWsEventEnvelope) => void,
  ): () => void;
  isConnected(): boolean;
}

// --- Dependencies ---

export interface BridgeEventSourceDeps {
  readonly wsUrl: string;
  readonly onDisconnect?: (reason: string) => void;
  readonly onReconnected?: () => void;
  readonly reconnect?: {
    readonly enabled: boolean;
    readonly maxRetries: number;
    readonly baseDelayMs: number;
  };
}

// --- Factory ---

export function createBridgeEventSource(deps: BridgeEventSourceDeps): BridgeEventSource {
  let ws: WebSocket | null = null;
  let connected = false;
  let retryCount = 0;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let disposed = false;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const typedHandlers = new Map<BridgeWsEventType, Set<(data: any, timestamp: string) => void>>();
  const anyHandlers = new Set<(envelope: BridgeWsEventEnvelope) => void>();

  function connect(): void {
    if (disposed) return;
    if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    ws = new WebSocket(deps.wsUrl);

    ws.onopen = () => {
      connected = true;
      // retryCount is reset only when we receive a message (stable connection),
      // not on open, to prevent infinite reconnect loops from open-then-close.
    };

    ws.onmessage = (event: MessageEvent) => {
      // Receiving a message means the connection is stable — safe to reset retry count
      const wasReconnecting = retryCount > 0;
      retryCount = 0;
      if (wasReconnecting) {
        deps.onReconnected?.();
      }
      try {
        const envelope = JSON.parse(event.data as string) as BridgeWsEventEnvelope;
        dispatch(envelope);
      } catch {
        // Ignore malformed messages
      }
    };

    ws.onclose = (event: CloseEvent) => {
      connected = false;
      deps.onDisconnect?.(event.reason || 'connection closed');
      maybeReconnect();
    };

    ws.onerror = () => {
      // onerror is always followed by onclose in browsers
    };
  }

  function disconnect(): void {
    disposed = true;
    clearReconnectTimer();
    if (ws) {
      ws.onclose = null;
      ws.onerror = null;
      ws.onmessage = null;
      ws.onopen = null;
      ws.close(1000, 'client disconnect');
      ws = null;
    }
    connected = false;
  }

  function dispatch(envelope: BridgeWsEventEnvelope): void {
    const typed = typedHandlers.get(envelope.event);
    if (typed) {
      for (const handler of typed) {
        handler(envelope.data, envelope.timestamp);
      }
    }
    for (const handler of anyHandlers) {
      handler(envelope);
    }
  }

  function onEvent<T extends BridgeWsEventType>(
    type: T,
    handler: (data: BridgeWsEventPayloadMap[T], timestamp: string) => void,
  ): () => void {
    let set = typedHandlers.get(type);
    if (!set) {
      set = new Set();
      typedHandlers.set(type, set);
    }
    set.add(handler);
    return () => { set!.delete(handler); };
  }

  function onAny(handler: (envelope: BridgeWsEventEnvelope) => void): () => void {
    anyHandlers.add(handler);
    return () => { anyHandlers.delete(handler); };
  }

  function isConnected(): boolean {
    return connected;
  }

  function maybeReconnect(): void {
    if (disposed) return;
    const cfg = deps.reconnect;
    if (!cfg?.enabled) return;
    if (retryCount >= cfg.maxRetries) return;

    retryCount++;
    const delay = cfg.baseDelayMs * Math.pow(2, retryCount - 1);
    reconnectTimer = setTimeout(() => {
      connect();
    }, delay);
  }

  function clearReconnectTimer(): void {
    if (reconnectTimer !== null) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
  }

  return { connect, disconnect, onEvent, onAny, isConnected };
}
