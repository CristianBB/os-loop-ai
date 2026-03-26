const SECRET_KEY_PATTERNS = /(?:secret|token|key|password|credential|auth|bearer|api_key|apikey|access_token|private)/i;
const MAX_ARG_STRING_LENGTH = 200;
const MAX_RESULT_SUMMARY_LENGTH = 500;

export function sanitizeToolArgs(args: Record<string, unknown>): Record<string, unknown> {
  const sanitized: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(args)) {
    if (SECRET_KEY_PATTERNS.test(key)) {
      sanitized[key] = '[REDACTED]';
    } else if (typeof value === 'string') {
      sanitized[key] = value.length > MAX_ARG_STRING_LENGTH
        ? value.slice(0, MAX_ARG_STRING_LENGTH) + '...'
        : value;
    } else if (typeof value === 'object' && value !== null) {
      if (Array.isArray(value)) {
        sanitized[key] = `[Array(${value.length})]`;
      } else {
        sanitized[key] = sanitizeToolArgs(value as Record<string, unknown>);
      }
    } else {
      sanitized[key] = value;
    }
  }

  return sanitized;
}

export function summarizeToolResult(result: unknown): string {
  if (result === null || result === undefined) {
    return 'null';
  }

  if (typeof result === 'string') {
    return result.length > MAX_RESULT_SUMMARY_LENGTH
      ? result.slice(0, MAX_RESULT_SUMMARY_LENGTH) + '...'
      : result;
  }

  if (typeof result === 'number' || typeof result === 'boolean') {
    return String(result);
  }

  if (Array.isArray(result)) {
    return `[Array(${result.length})]`;
  }

  if (typeof result === 'object') {
    const json = JSON.stringify(result);
    return json.length > MAX_RESULT_SUMMARY_LENGTH
      ? json.slice(0, MAX_RESULT_SUMMARY_LENGTH) + '...'
      : json;
  }

  return String(result).slice(0, MAX_RESULT_SUMMARY_LENGTH);
}
