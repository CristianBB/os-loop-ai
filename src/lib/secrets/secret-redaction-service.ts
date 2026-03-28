/**
 * Secret redaction service — replaces known secret values in output text
 * with __OSL_SECRET[<secretId>]__ placeholders before the text reaches the LLM.
 */

export interface RedactionContext {
  readonly secrets: ReadonlyMap<string, string>;
}

export function createRedactionContext(
  secrets: ReadonlyMap<string, string>,
): RedactionContext {
  return { secrets };
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function redactString(text: string, ctx: RedactionContext): string {
  if (ctx.secrets.size === 0) return text;

  // Build entries sorted by value length descending (longest match first)
  const entries = [...ctx.secrets.entries()]
    .filter(([, value]) => value.length > 0)
    .sort((a, b) => b[1].length - a[1].length);

  if (entries.length === 0) return text;

  // Build a single alternation regex from all secret values
  const pattern = entries.map(([, value]) => escapeRegex(value)).join('|');
  const regex = new RegExp(pattern, 'g');

  // Build a reverse lookup: value -> secretId (first match wins due to sort order)
  const valueToId = new Map<string, string>();
  for (const [id, value] of entries) {
    if (!valueToId.has(value)) {
      valueToId.set(value, id);
    }
  }

  return text.replace(regex, (matched) => {
    const secretId = valueToId.get(matched)!;
    return `__OSL_SECRET[${secretId}]__`;
  });
}
