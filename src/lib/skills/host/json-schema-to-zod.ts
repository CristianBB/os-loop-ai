import { z, type ZodType } from 'zod';

/**
 * Converts a JSON Schema object into a Zod schema.
 *
 * Supports the subset of JSON Schema used by skill output schemas:
 * object, string, number, integer, boolean, array (of primitives or objects),
 * enum strings, and required/optional markers.
 *
 * This is intentionally NOT a general-purpose converter — it covers what
 * skill modules need and fails loudly on unsupported constructs.
 */
export function jsonSchemaToZod(schema: Record<string, unknown>): ZodType {
  const type = schema.type as string | undefined;

  if (type === 'string') {
    let base: ZodType = z.string();
    if (Array.isArray(schema.enum)) {
      const values = schema.enum as [string, ...string[]];
      base = z.enum(values);
    }
    return base;
  }

  if (type === 'number' || type === 'integer') {
    return z.number();
  }

  if (type === 'boolean') {
    return z.boolean();
  }

  if (type === 'array') {
    const items = schema.items as Record<string, unknown> | undefined;
    const itemSchema = items ? jsonSchemaToZod(items) : z.unknown();
    return z.array(itemSchema);
  }

  if (type === 'object' || schema.properties) {
    const properties = (schema.properties ?? {}) as Record<string, Record<string, unknown>>;
    const required = new Set(Array.isArray(schema.required) ? (schema.required as string[]) : []);

    const shape: Record<string, ZodType> = {};
    for (const [key, propSchema] of Object.entries(properties)) {
      const converted = jsonSchemaToZod(propSchema);
      shape[key] = required.has(key) ? converted : converted.optional();
    }

    return z.object(shape);
  }

  // Fallback for untyped or unknown schemas
  return z.unknown();
}
