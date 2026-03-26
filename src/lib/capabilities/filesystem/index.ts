export { createFileSystemCapabilityProvider } from './filesystem-capability-provider';
export type { FileSystemCapabilityProviderDeps } from './filesystem-capability-provider';
export { createPermissionManager } from './permission-manager';
export type { PermissionManagerDeps } from './permission-manager';
export {
  FilesystemPermissionRequiredError,
  FilesystemHandleMissingError,
  FilesystemAccessDeniedError,
} from './errors';
