import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { isFileSystemAccessSupported } from '@/lib/capabilities/filesystem/filesystem-api-detection';

describe('isFileSystemAccessSupported', () => {
  const originalShowOpenFilePicker = globalThis.window?.showOpenFilePicker;
  const originalShowDirectoryPicker = globalThis.window?.showDirectoryPicker;

  afterEach(() => {
    if (typeof globalThis.window !== 'undefined') {
      if (originalShowOpenFilePicker) {
        (globalThis.window as any).showOpenFilePicker = originalShowOpenFilePicker;
      } else {
        delete (globalThis.window as any).showOpenFilePicker;
      }
      if (originalShowDirectoryPicker) {
        (globalThis.window as any).showDirectoryPicker = originalShowDirectoryPicker;
      } else {
        delete (globalThis.window as any).showDirectoryPicker;
      }
    }
  });

  it('returns true when both showOpenFilePicker and showDirectoryPicker exist', () => {
    (globalThis.window as any).showOpenFilePicker = vi.fn();
    (globalThis.window as any).showDirectoryPicker = vi.fn();

    expect(isFileSystemAccessSupported()).toBe(true);
  });

  it('returns false when showOpenFilePicker is undefined', () => {
    delete (globalThis.window as any).showOpenFilePicker;
    (globalThis.window as any).showDirectoryPicker = vi.fn();

    expect(isFileSystemAccessSupported()).toBe(false);
  });

  it('returns false when showDirectoryPicker is undefined', () => {
    (globalThis.window as any).showOpenFilePicker = vi.fn();
    delete (globalThis.window as any).showDirectoryPicker;

    expect(isFileSystemAccessSupported()).toBe(false);
  });

  it('returns false when both are undefined', () => {
    delete (globalThis.window as any).showOpenFilePicker;
    delete (globalThis.window as any).showDirectoryPicker;

    expect(isFileSystemAccessSupported()).toBe(false);
  });
});
