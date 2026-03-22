import type { IsoDateString, UUIDv7 } from '@/types';

let lastTimestamp = 0;
let counter = 0;

/**
 * Generates a UUIDv7 — a time-ordered UUID with millisecond precision
 * and a monotonic counter for sub-millisecond ordering.
 *
 * Format: tttttttt-tttt-7cxx-yxxx-xxxxxxxxxxxx
 *   t = timestamp (48 bits from Date.now())
 *   7 = version nibble
 *   c = monotonic counter (4 bits, resets each millisecond)
 *   y = variant (10xx binary → 8, 9, a, or b hex)
 *   x = random
 */
export function generateId(): UUIDv7 {
  const timestamp = Date.now();

  if (timestamp === lastTimestamp) {
    counter++;
  } else {
    lastTimestamp = timestamp;
    counter = 0;
  }

  const random = crypto.randomUUID();

  // Encode 48-bit timestamp into first 12 hex characters
  const hex = timestamp.toString(16).padStart(12, '0');
  const timePart1 = hex.slice(0, 8);
  const timePart2 = hex.slice(8, 12);

  // Take random portions from crypto.randomUUID()
  const parts = random.split('-');
  const randomMid = parts[2].slice(1); // 3 random hex chars after version nibble
  const variantAndRandom = parts[3];
  const randomEnd = parts[4];

  // Embed counter into the first nibble after version for sub-ms ordering
  const counterHex = (counter & 0xf).toString(16);
  const midWithCounter = counterHex + randomMid.slice(1);

  // Set variant nibble to 10xx binary (8, 9, a, or b)
  const variantNibble = (0x8 | (parseInt(variantAndRandom[0], 16) & 0x3)).toString(16);
  const correctedVariant = variantNibble + variantAndRandom.slice(1);

  return `${timePart1}-${timePart2}-7${midWithCounter}-${correctedVariant}-${randomEnd}` as UUIDv7;
}

/**
 * Returns the current time as a branded IsoDateString.
 */
export function now(): IsoDateString {
  return new Date().toISOString() as IsoDateString;
}
