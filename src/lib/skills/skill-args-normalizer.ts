/**
 * Normalizes skill execution args to match the declared inputSchema.
 *
 * LLMs frequently produce mismatched types — e.g. a bare string when the
 * schema declares an array, or a string "10" when the schema expects a number.
 * This function applies lightweight coercions so skills receive the types they
 * declared in their manifest.
 */
export function normalizeArgsToSchema(
  args: Record<string, unknown>,
  schema: Record<string, unknown>,
): Record<string, unknown> {
  const properties = schema.properties as Record<string, Record<string, unknown>> | undefined;
  if (!properties) return args;

  const result = { ...args };

  for (const [key, propSchema] of Object.entries(properties)) {
    if (!(key in result) || result[key] === null || result[key] === undefined) continue;

    const value = result[key];
    const expectedType = propSchema.type as string | undefined;
    if (!expectedType) continue;

    if (expectedType === 'array' && !Array.isArray(value)) {
      result[key] = [value];
    } else if ((expectedType === 'number' || expectedType === 'integer') && typeof value === 'string') {
      const num = Number(value);
      if (!Number.isNaN(num)) {
        result[key] = num;
      }
    } else if (expectedType === 'boolean' && typeof value === 'string') {
      if (value === 'true') result[key] = true;
      else if (value === 'false') result[key] = false;
    }
  }

  return result;
}
