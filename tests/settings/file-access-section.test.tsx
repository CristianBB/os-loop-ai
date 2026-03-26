import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { createStore } from 'zustand/vanilla';
import type { FilesystemStoreState } from '@/stores/filesystem-store';
import { FilesystemStoreContext } from '@/stores/filesystem-store-context';
import { FileAccessSection } from '@/components/settings/file-access-section';
import type { FilesystemHandleRecord, IsoDateString, UUIDv7 } from '@/types';

const HANDLE_ID = '01942e8f-0001-7000-8000-000000000010' as UUIDv7;

const TEST_HANDLE: FilesystemHandleRecord = {
  id: HANDLE_ID,
  kind: 'file',
  name: 'readme.txt',
  handle: null as unknown as FileSystemFileHandle,
  grantedToSkillIds: ['01942e8f-0001-7000-8000-000000000099' as UUIDv7],
  createdAt: '2025-02-01T00:00:00.000Z' as IsoDateString,
};

function makeFilesystemStore(overrides: Partial<FilesystemStoreState> = {}) {
  return createStore<FilesystemStoreState>()(() => ({
    handles: [],
    handlePermissionStatuses: {},
    loading: false,
    error: null,
    loadHandles: vi.fn(),
    revokeHandle: vi.fn(),
    revalidateHandle: vi.fn(),
    ...overrides,
  }));
}

function renderWithStore(store: ReturnType<typeof makeFilesystemStore>) {
  return render(
    <FilesystemStoreContext.Provider value={store}>
      <FileAccessSection />
    </FilesystemStoreContext.Provider>,
  );
}

describe('FileAccessSection', () => {
  it('renders file handle with permission status', () => {
    const store = makeFilesystemStore({
      handles: [TEST_HANDLE],
      handlePermissionStatuses: { [HANDLE_ID]: 'granted' },
    });
    renderWithStore(store);

    expect(screen.getByText('readme.txt')).toBeInTheDocument();
    expect(screen.getByText('Granted')).toBeInTheDocument();
  });

  it('revoke button calls revokeHandle', () => {
    const revokeHandle = vi.fn();
    const store = makeFilesystemStore({
      handles: [TEST_HANDLE],
      handlePermissionStatuses: { [HANDLE_ID]: 'granted' },
      revokeHandle,
    });
    renderWithStore(store);

    fireEvent.click(screen.getByRole('button', { name: /revoke/i }));

    expect(revokeHandle).toHaveBeenCalledWith(HANDLE_ID);
  });

  it('shows empty state when no handles', () => {
    const store = makeFilesystemStore({ handles: [] });
    renderWithStore(store);

    expect(
      screen.getByText(/no filesystem handles registered/i),
    ).toBeInTheDocument();
  });
});
