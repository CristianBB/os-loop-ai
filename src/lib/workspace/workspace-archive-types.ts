export interface WorkspaceArchive {
  formatVersion: 1;
  dbSchemaVersion: number;
  exportedAt: string;
  vaultPassphrase: string;
  tables: Record<string, unknown[]>;
}

export interface ImportResult {
  success: boolean;
  tablesImported: Record<string, number>;
  warnings: string[];
}
