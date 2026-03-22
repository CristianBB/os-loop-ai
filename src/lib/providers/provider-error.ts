import type { ProviderVendor } from './provider-config';

export type ProviderErrorCode =
  | 'auth'
  | 'rate_limit'
  | 'context_length'
  | 'network'
  | 'unsupported_capability'
  | 'invalid_response'
  | 'unknown';

const RETRYABLE_CODES: ReadonlySet<ProviderErrorCode> = new Set(['rate_limit', 'network']);

export class ProviderError extends Error {
  readonly code: ProviderErrorCode;
  readonly providerId: string;
  readonly httpStatus: number | null;
  readonly retryable: boolean;
  readonly vendor: ProviderVendor | null;

  constructor(params: {
    code: ProviderErrorCode;
    message: string;
    providerId: string;
    httpStatus?: number;
    vendor?: ProviderVendor;
    cause?: unknown;
  }) {
    super(params.message, { cause: params.cause });
    this.name = 'ProviderError';
    this.code = params.code;
    this.providerId = params.providerId;
    this.httpStatus = params.httpStatus ?? null;
    this.vendor = params.vendor ?? null;
    this.retryable = RETRYABLE_CODES.has(params.code);
  }
}

export function classifyHttpError(
  status: number,
  body: string,
  _vendor: ProviderVendor,
): ProviderErrorCode {
  if (status === 401 || status === 403) return 'auth';
  if (status === 429) return 'rate_limit';

  if (status === 400) {
    const lower = body.toLowerCase();
    if (
      lower.includes('maximum context length') ||
      lower.includes('prompt is too long') ||
      lower.includes('max tokens') ||
      lower.includes('too many tokens')
    ) {
      return 'context_length';
    }
  }

  if (status >= 500) return 'unknown';

  return 'unknown';
}
