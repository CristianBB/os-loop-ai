/**
 * Shared primitive types used across all contract groups.
 */

/** ISO 8601 date string (e.g. "2025-01-15T10:30:00.000Z"). */
export type IsoDateString = string & { readonly __brand: 'IsoDateString' };

/** UUIDv7 identifier string. */
export type UUIDv7 = string & { readonly __brand: 'UUIDv7' };

/** Entity with creation and update timestamps. */
export interface Timestamped {
  readonly createdAt: IsoDateString;
  readonly updatedAt: IsoDateString;
}

/** Entity with a monotonically increasing version number. */
export interface Versioned {
  readonly version: number;
}
