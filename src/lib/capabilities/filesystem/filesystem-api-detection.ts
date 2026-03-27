/**
 * Detects whether the File System Access API is available in the current browser.
 * This API is only supported in Chromium-based browsers (Chrome, Edge, Opera).
 * Firefox and Safari do not support it.
 */
export function isFileSystemAccessSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof (window as any).showOpenFilePicker === 'function' &&
    typeof (window as any).showDirectoryPicker === 'function'
  );
}
