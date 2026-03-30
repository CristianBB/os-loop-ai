/**
 * Bridge error types.
 */

export type BridgeErrorCode =
  | 'CONNECTION_REFUSED'
  | 'HANDSHAKE_FAILED'
  | 'SESSION_EXPIRED'
  | 'UNAUTHORIZED'
  | 'BRIDGE_NOT_FOUND'
  | 'CAPABILITY_UNAVAILABLE';

export class BridgeError extends Error {
  readonly code: BridgeErrorCode;
  readonly statusCode: number | null;

  constructor(code: BridgeErrorCode, message: string, statusCode?: number) {
    super(message);
    this.name = 'BridgeError';
    this.code = code;
    this.statusCode = statusCode ?? null;
  }
}
