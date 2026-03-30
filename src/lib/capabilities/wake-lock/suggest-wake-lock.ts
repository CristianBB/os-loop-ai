import type { RunMetadata } from '@/types';

const DEFAULT_THRESHOLD_MS = 60_000;

export function shouldSuggestWakeLock(
  metadata?: RunMetadata,
  threshold: number = DEFAULT_THRESHOLD_MS,
): boolean {
  if (!metadata) return false;
  if (metadata.requiresLongRunning === true) return true;
  if (metadata.estimatedDuration !== undefined && metadata.estimatedDuration > threshold) return true;
  return false;
}
