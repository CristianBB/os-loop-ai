export class FilesystemPermissionRequiredError extends Error {
  readonly code = 'FILESYSTEM_PERMISSION_REQUIRED' as const;

  constructor(
    public readonly handleId: string,
    public readonly handleName: string,
    public readonly mode: 'read' | 'readwrite',
  ) {
    super(`Filesystem permission required for "${handleName}" (mode: ${mode})`);
    this.name = 'FilesystemPermissionRequiredError';
  }
}

export class FilesystemHandleMissingError extends Error {
  readonly code = 'FILESYSTEM_HANDLE_MISSING' as const;

  constructor(
    public readonly handleId: string,
    public readonly operation: 'read' | 'write',
  ) {
    super(`Filesystem handle "${handleId}" not found for ${operation} operation`);
    this.name = 'FilesystemHandleMissingError';
  }
}

export class FilesystemAccessDeniedError extends Error {
  readonly code = 'FILESYSTEM_ACCESS_DENIED' as const;

  constructor(
    public readonly handleId: string,
    public readonly skillId: string,
  ) {
    super(`Skill "${skillId}" is not authorized to access handle "${handleId}"`);
    this.name = 'FilesystemAccessDeniedError';
  }
}
