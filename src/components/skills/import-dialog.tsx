'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import { useSkillStoreApi } from '@/stores/skill-store-context';
import { Button } from '@/components/ui/button';
import type { SkillExportPackage } from '@/types';

export function ImportDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const storeApi = useSkillStoreApi();
  const [json, setJson] = useState('');
  const [error, setError] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const preview = useMemo<SkillExportPackage | null>(() => {
    if (!json.trim()) return null;
    try {
      const parsed = JSON.parse(json);
      if (parsed && typeof parsed === 'object' && parsed.formatVersion === '2.0' && parsed.name) {
        return parsed as SkillExportPackage;
      }
    } catch {
      // Silent — preview is best-effort
    }
    return null;
  }, [json]);

  const handleFileRead = useCallback((file: File) => {
    if (file.size > 1024 * 1024) {
      setError('File too large. Maximum size is 1MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const text = reader.result as string;
      setJson(text);
      setFileName(file.name);
      setError('');
    };
    reader.onerror = () => {
      setError('Failed to read file.');
    };
    reader.readAsText(file);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragging(false);
      const file = e.dataTransfer.files[0];
      if (file) handleFileRead(file);
    },
    [handleFileRead],
  );

  const handleFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) handleFileRead(file);
    },
    [handleFileRead],
  );

  if (!open) return null;

  async function handleImport(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await storeApi.getState().importSkill(json);
      setJson('');
      setFileName(null);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid skill package');
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" role="dialog" aria-modal="true">
      <div className="w-full max-w-lg rounded-lg bg-background p-6 shadow-lg">
        <h2 className="text-lg font-semibold">Import Skill</h2>
        <form onSubmit={handleImport} className="mt-4 space-y-4">
          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="import-json" className="block text-sm font-medium">
                Paste Skill JSON
              </label>
              <div className="flex items-center gap-2">
                {fileName && (
                  <span className="text-xs text-muted-foreground">{fileName}</span>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                >
                  Browse File
                </Button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json"
                  className="hidden"
                  onChange={handleFileChange}
                  data-testid="file-input"
                />
              </div>
            </div>
            <div
              className={`mt-1 rounded-md border-2 border-dashed transition-colors ${
                dragging ? 'border-primary bg-primary/5' : 'border-transparent'
              }`}
              onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
              data-testid="drop-zone"
            >
              <textarea
                id="import-json"
                value={json}
                onChange={(e) => { setJson(e.target.value); setFileName(null); }}
                className="w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-xs"
                rows={10}
                placeholder="Paste exported skill JSON here, or drag and drop a .json file..."
              />
            </div>
          </div>

          {preview && (
            <div className="rounded-md border bg-muted/50 p-3" data-testid="import-preview">
              <h3 className="text-sm font-semibold">{preview.name}</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                v{preview.version} by {preview.author}
              </p>
              {preview.description && (
                <p className="mt-1 text-xs text-muted-foreground">{preview.description}</p>
              )}
              <div className="mt-2 flex flex-wrap gap-2 text-xs text-muted-foreground">
                {preview.manifest?.capabilities && (
                  <span>
                    {preview.manifest.capabilities.length} {preview.manifest.capabilities.length === 1 ? 'capability' : 'capabilities'}
                  </span>
                )}
                {preview.manifest?.requiredBindings && preview.manifest.requiredBindings.length > 0 && (
                  <span>
                    {preview.manifest.requiredBindings.length} vault {preview.manifest.requiredBindings.length === 1 ? 'binding' : 'bindings'} required
                  </span>
                )}
                {preview.manifest?.permissions && preview.manifest.permissions.length > 0 && (
                  <span>
                    {preview.manifest.permissions.length} {preview.manifest.permissions.length === 1 ? 'permission' : 'permissions'}
                  </span>
                )}
              </div>
            </div>
          )}

          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
            <Button type="submit">Import</Button>
          </div>
        </form>
      </div>
    </div>
  );
}
