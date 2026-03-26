/**
 * Recursively ensures every `type: "object"` node in a JSON schema
 * has `additionalProperties` set to `false`.
 *
 * Claude and OpenAI (strict mode) require `additionalProperties: false`
 * on every object node. This utility forces `false` on all object nodes,
 * overriding any existing value (including `true`).
 */
export function ensureAdditionalPropertiesFalse(
  schema: Record<string, unknown>,
): Record<string, unknown> {
  return processNode(structuredClone(schema));
}

function processNode(node: Record<string, unknown>): Record<string, unknown> {
  if (typeof node !== 'object' || node === null || Array.isArray(node)) {
    return node;
  }

  const isObject =
    node.type === 'object' || ('properties' in node && !('type' in node));

  if (isObject) {
    node.additionalProperties = false;
  }

  // Recurse into properties
  if (node.properties && typeof node.properties === 'object') {
    const props = node.properties as Record<string, Record<string, unknown>>;
    for (const key of Object.keys(props)) {
      if (typeof props[key] === 'object' && props[key] !== null) {
        props[key] = processNode(props[key]);
      }
    }
  }

  // Recurse into items (array schemas)
  if (node.items && typeof node.items === 'object' && !Array.isArray(node.items)) {
    node.items = processNode(node.items as Record<string, unknown>);
  } else if (Array.isArray(node.items)) {
    node.items = (node.items as Record<string, unknown>[]).map((item) =>
      typeof item === 'object' && item !== null ? processNode(item) : item,
    );
  }

  // Recurse into combinators
  for (const combinator of ['anyOf', 'oneOf', 'allOf'] as const) {
    if (Array.isArray(node[combinator])) {
      node[combinator] = (node[combinator] as Record<string, unknown>[]).map(
        (variant) =>
          typeof variant === 'object' && variant !== null
            ? processNode(variant)
            : variant,
      );
    }
  }

  // Recurse into $defs / definitions
  for (const defsKey of ['$defs', 'definitions'] as const) {
    if (node[defsKey] && typeof node[defsKey] === 'object') {
      const defs = node[defsKey] as Record<string, Record<string, unknown>>;
      for (const key of Object.keys(defs)) {
        if (typeof defs[key] === 'object' && defs[key] !== null) {
          defs[key] = processNode(defs[key]);
        }
      }
    }
  }

  return node;
}
