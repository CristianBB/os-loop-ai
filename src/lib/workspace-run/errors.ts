/**
 * Thrown when an optimistic concurrency check fails due to a stale lockVersion.
 */
export class ConflictError extends Error {
  constructor(
    public readonly entityId: string,
    message?: string,
  ) {
    super(message ?? `Conflict on entity ${entityId}: stale lockVersion`);
    this.name = 'ConflictError';
  }
}
