import type { UUIDv7, IsoDateString } from './common';

export type CommandWhitelistSource = 'approval_card' | 'settings';

export interface CommandWhitelistEntry {
  readonly id: UUIDv7;
  readonly command: string;
  readonly createdAt: IsoDateString;
  readonly source: CommandWhitelistSource;
}
