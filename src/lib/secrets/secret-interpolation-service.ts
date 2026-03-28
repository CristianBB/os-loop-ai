/**
 * Secret interpolation service — resolves __OSL_SECRET[<secretId>]__ placeholders
 * in strings via the vault. Used at execution boundaries before sending requests
 * to the bridge.
 */

const PLACEHOLDER_REGEX = /__OSL_SECRET\[([^\]]+)\]__/g;
const PLACEHOLDER_TEST = /__OSL_SECRET\[[^\]]+\]__/;

export interface InterpolationResult {
  readonly resolved: string;
  readonly secretsUsed: Map<string, string>;
}

export interface InterpolationDeps {
  decryptSecret: (secretId: string) => Promise<string>;
}

export function containsPlaceholders(input: string): boolean {
  return PLACEHOLDER_TEST.test(input);
}

export function extractPlaceholderIds(input: string): string[] {
  const ids = new Set<string>();
  let match: RegExpExecArray | null;
  const re = new RegExp(PLACEHOLDER_REGEX.source, 'g');
  while ((match = re.exec(input)) !== null) {
    ids.add(match[1]);
  }
  return [...ids];
}

export async function interpolateString(
  input: string,
  deps: InterpolationDeps,
): Promise<InterpolationResult> {
  const ids = extractPlaceholderIds(input);
  if (ids.length === 0) {
    return { resolved: input, secretsUsed: new Map() };
  }

  const secretsUsed = new Map<string, string>();
  for (const id of ids) {
    const value = await deps.decryptSecret(id);
    secretsUsed.set(id, value);
  }

  const resolved = input.replace(
    new RegExp(PLACEHOLDER_REGEX.source, 'g'),
    (_match, id: string) => secretsUsed.get(id)!,
  );

  return { resolved, secretsUsed };
}

export async function interpolateStringArray(
  inputs: readonly string[],
  deps: InterpolationDeps,
): Promise<{ resolved: string[]; secretsUsed: Map<string, string> }> {
  const allIds = new Set<string>();
  for (const s of inputs) {
    for (const id of extractPlaceholderIds(s)) {
      allIds.add(id);
    }
  }

  if (allIds.size === 0) {
    return { resolved: [...inputs], secretsUsed: new Map() };
  }

  const secretsUsed = new Map<string, string>();
  for (const id of allIds) {
    const value = await deps.decryptSecret(id);
    secretsUsed.set(id, value);
  }

  const resolved = inputs.map((s) =>
    s.replace(
      new RegExp(PLACEHOLDER_REGEX.source, 'g'),
      (_match, id: string) => secretsUsed.get(id)!,
    ),
  );

  return { resolved, secretsUsed };
}

export async function interpolateRecord(
  input: Readonly<Record<string, string>>,
  deps: InterpolationDeps,
): Promise<{ resolved: Record<string, string>; secretsUsed: Map<string, string> }> {
  const values = Object.values(input);
  const allIds = new Set<string>();
  for (const v of values) {
    for (const id of extractPlaceholderIds(v)) {
      allIds.add(id);
    }
  }

  if (allIds.size === 0) {
    return { resolved: { ...input }, secretsUsed: new Map() };
  }

  const secretsUsed = new Map<string, string>();
  for (const id of allIds) {
    const value = await deps.decryptSecret(id);
    secretsUsed.set(id, value);
  }

  const resolved: Record<string, string> = {};
  for (const [key, val] of Object.entries(input)) {
    resolved[key] = val.replace(
      new RegExp(PLACEHOLDER_REGEX.source, 'g'),
      (_match, id: string) => secretsUsed.get(id)!,
    );
  }

  return { resolved, secretsUsed };
}
