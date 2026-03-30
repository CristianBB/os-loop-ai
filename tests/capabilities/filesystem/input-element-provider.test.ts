import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createInputElementProvider } from '@/lib/capabilities/filesystem/input-element-provider';
import type { InputElementProviderDeps } from '@/lib/capabilities/filesystem/input-element-provider';
import type { UUIDv7 } from '@/types';
import { FilesystemRelinkUnavailableError, FilesystemPickerCancelledError } from '@/lib/capabilities/filesystem/errors';
import { createTestIdGen, createTestTsGen, createMockEventBus, resetIdCounter } from './filesystem-test-helpers';

function createMockFileInput() {
  let changeHandler: ((e: Event) => void) | null = null;
  const input = {
    type: '',
    accept: '',
    multiple: false,
    webkitdirectory: false,
    style: { display: '' },
    files: null as FileList | null,
    click: vi.fn(),
    addEventListener: vi.fn((event: string, handler: (e: Event) => void) => {
      if (event === 'change') changeHandler = handler;
    }),
    removeEventListener: vi.fn(),
    remove: vi.fn(),
    // Helper to simulate user selecting files
    _simulateSelection(files: File[]) {
      const fileList = Object.assign(files, { item: (i: number) => files[i] ?? null }) as unknown as FileList;
      input.files = fileList;
      if (changeHandler) changeHandler(new Event('change'));
    },
    _simulateCancel() {
      const emptyList = Object.assign([], { item: () => null }) as unknown as FileList;
      input.files = emptyList;
      if (changeHandler) changeHandler(new Event('change'));
    },
  } as unknown as HTMLInputElement & {
    _simulateSelection(files: File[]): void;
    _simulateCancel(): void;
  };
  return input;
}

function createMockAnchor() {
  return {
    href: '',
    download: '',
    click: vi.fn(),
  } as unknown as HTMLAnchorElement;
}

function createDeps(overrides: Partial<InputElementProviderDeps> = {}): InputElementProviderDeps {
  return {
    eventBus: createMockEventBus(),
    idGen: createTestIdGen(),
    tsGen: createTestTsGen(),
    runId: 'run-1' as UUIDv7,
    createFileInput: () => createMockFileInput() as unknown as HTMLInputElement,
    createAnchorElement: () => createMockAnchor(),
    createObjectURL: () => 'blob:mock-url',
    revokeObjectURL: vi.fn(),
    ...overrides,
  };
}

const testSkillId = 'skill-1' as UUIDv7;

describe('InputElementProvider', () => {
  beforeEach(() => {
    resetIdCounter();
  });

  describe('openFile', () => {
    it('resolves with handleId and name when user selects a file', async () => {
      const mockInput = createMockFileInput();
      const deps = createDeps({ createFileInput: () => mockInput as unknown as HTMLInputElement });
      const provider = createInputElementProvider(deps);

      const promise = provider.openFile(testSkillId);

      // Simulate user selecting a file
      const testFile = new File(['hello world'], 'test.txt', { type: 'text/plain' });
      mockInput._simulateSelection([testFile]);

      const result = await promise;
      expect(result.handleId).toBeDefined();
      expect(result.name).toBe('test.txt');
    });

    it('rejects when user cancels the picker', async () => {
      const mockInput = createMockFileInput();
      const deps = createDeps({ createFileInput: () => mockInput as unknown as HTMLInputElement });
      const provider = createInputElementProvider(deps);

      const promise = provider.openFile(testSkillId);
      mockInput._simulateCancel();

      await expect(promise).rejects.toThrow(FilesystemPickerCancelledError);
    });

    it('emits filesystem.handle_opened event on selection', async () => {
      const mockInput = createMockFileInput();
      const eventBus = createMockEventBus();
      const deps = createDeps({ createFileInput: () => mockInput as unknown as HTMLInputElement, eventBus });
      const provider = createInputElementProvider(deps);

      const promise = provider.openFile(testSkillId);
      mockInput._simulateSelection([new File(['content'], 'doc.txt')]);
      await promise;

      expect(eventBus.emitted.some((e) => e.type === 'filesystem.handle_opened')).toBe(true);
    });
  });

  describe('openDirectory', () => {
    it('resolves with handleId and name when user selects a directory', async () => {
      const mockInput = createMockFileInput();
      const deps = createDeps({ createFileInput: () => mockInput as unknown as HTMLInputElement });
      const provider = createInputElementProvider(deps);

      const promise = provider.openDirectory(testSkillId);

      // Simulate files from webkitdirectory (paths include directory name)
      const file1 = new File(['a'], 'file1.txt');
      Object.defineProperty(file1, 'webkitRelativePath', { value: 'my-folder/file1.txt' });
      const file2 = new File(['b'], 'file2.txt');
      Object.defineProperty(file2, 'webkitRelativePath', { value: 'my-folder/file2.txt' });
      mockInput._simulateSelection([file1, file2]);

      const result = await promise;
      expect(result.handleId).toBeDefined();
      expect(result.name).toBe('my-folder');
    });

    it('sets webkitdirectory attribute on the input', async () => {
      const mockInput = createMockFileInput();
      const deps = createDeps({ createFileInput: () => mockInput as unknown as HTMLInputElement });
      const provider = createInputElementProvider(deps);

      const promise = provider.openDirectory(testSkillId);
      mockInput._simulateSelection([
        Object.assign(new File(['a'], 'f.txt'), { webkitRelativePath: 'dir/f.txt' }),
      ]);
      await promise;

      expect((mockInput as any).webkitdirectory).toBe(true);
    });

    it('rejects when user cancels', async () => {
      const mockInput = createMockFileInput();
      const deps = createDeps({ createFileInput: () => mockInput as unknown as HTMLInputElement });
      const provider = createInputElementProvider(deps);

      const promise = provider.openDirectory(testSkillId);
      mockInput._simulateCancel();

      await expect(promise).rejects.toThrow(FilesystemPickerCancelledError);
    });
  });

  describe('readFile', () => {
    it('returns content of a previously opened file', async () => {
      const mockInput = createMockFileInput();
      const deps = createDeps({ createFileInput: () => mockInput as unknown as HTMLInputElement });
      const provider = createInputElementProvider(deps);

      const openPromise = provider.openFile(testSkillId);
      mockInput._simulateSelection([new File(['file content here'], 'readme.md')]);
      const { handleId } = await openPromise;

      const result = await provider.readFile(handleId, testSkillId);
      expect(result.content).toBe('file content here');
      expect(result.name).toBe('readme.md');
    });

    it('throws when handle does not exist', async () => {
      const deps = createDeps();
      const provider = createInputElementProvider(deps);

      await expect(provider.readFile('nonexistent' as UUIDv7, testSkillId)).rejects.toThrow(
        /not found/,
      );
    });
  });

  describe('writeFile', () => {
    it('triggers a download and returns bytesWritten', async () => {
      const mockInput = createMockFileInput();
      const mockAnchor = createMockAnchor();
      const deps = createDeps({
        createFileInput: () => mockInput as unknown as HTMLInputElement,
        createAnchorElement: () => mockAnchor,
      });
      const provider = createInputElementProvider(deps);

      const openPromise = provider.openFile(testSkillId);
      mockInput._simulateSelection([new File(['old'], 'output.txt')]);
      const { handleId } = await openPromise;

      const result = await provider.writeFile(handleId, testSkillId, 'new content');
      expect(result.bytesWritten).toBe(new TextEncoder().encode('new content').byteLength);
      expect(result.name).toBe('output.txt');
      expect(mockAnchor.click).toHaveBeenCalled();
      expect(mockAnchor.download).toBe('output.txt');
    });

    it('throws when handle does not exist', async () => {
      const deps = createDeps();
      const provider = createInputElementProvider(deps);

      await expect(provider.writeFile('nonexistent' as UUIDv7, testSkillId, 'data')).rejects.toThrow(
        /not found/,
      );
    });
  });

  describe('listHandles', () => {
    it('returns handles tracked for the given skill', async () => {
      const mockInput = createMockFileInput();
      let inputCallCount = 0;
      const deps = createDeps({
        createFileInput: () => {
          inputCallCount++;
          return mockInput as unknown as HTMLInputElement;
        },
      });
      const provider = createInputElementProvider(deps);

      // Open a file
      const p1 = provider.openFile(testSkillId);
      mockInput._simulateSelection([new File(['a'], 'a.txt')]);
      await p1;

      const handles = await provider.listHandles(testSkillId);
      expect(handles).toHaveLength(1);
      expect(handles[0].kind).toBe('file');
      expect(handles[0].name).toBe('a.txt');
    });

    it('returns empty array for unknown skill', async () => {
      const deps = createDeps();
      const provider = createInputElementProvider(deps);

      const handles = await provider.listHandles('unknown-skill' as UUIDv7);
      expect(handles).toEqual([]);
    });
  });

  describe('relinkHandle', () => {
    it('throws FilesystemRelinkUnavailableError', async () => {
      const mockInput = createMockFileInput();
      const deps = createDeps({ createFileInput: () => mockInput as unknown as HTMLInputElement });
      const provider = createInputElementProvider(deps);

      const openPromise = provider.openFile(testSkillId);
      mockInput._simulateSelection([new File(['x'], 'x.txt')]);
      const { handleId } = await openPromise;

      await expect(provider.relinkHandle(handleId, testSkillId)).rejects.toThrow(
        FilesystemRelinkUnavailableError,
      );
    });
  });
});
