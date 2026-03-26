'use client';

import { useEffect } from 'react';
import { useFilesystemStore } from '@/stores/filesystem-store-context';
import { cn } from '@/lib/ui/cn';

const PERMISSION_COLORS: Record<string, string> = {
  granted: 'bg-green-500/10 text-green-600',
  denied: 'bg-red-500/10 text-red-600',
  prompt: 'bg-yellow-500/10 text-yellow-600',
  unknown: 'bg-gray-500/10 text-gray-500',
};

const PERMISSION_LABELS: Record<string, string> = {
  granted: 'Granted',
  denied: 'Denied',
  prompt: 'Prompt',
  unknown: 'Unknown',
};

const KIND_COLORS: Record<string, string> = {
  file: 'bg-blue-500/10 text-blue-600',
  directory: 'bg-purple-500/10 text-purple-600',
};

export function FileAccessSection() {
  const handles = useFilesystemStore((s) => s.handles);
  const handlePermissionStatuses = useFilesystemStore((s) => s.handlePermissionStatuses);
  const loading = useFilesystemStore((s) => s.loading);
  const error = useFilesystemStore((s) => s.error);
  const loadHandles = useFilesystemStore((s) => s.loadHandles);
  const revokeHandle = useFilesystemStore((s) => s.revokeHandle);
  const revalidateHandle = useFilesystemStore((s) => s.revalidateHandle);

  useEffect(() => {
    void loadHandles();
  }, [loadHandles]);

  if (loading) {
    return <div className="text-sm text-muted-foreground">Loading file handles...</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-sm font-semibold text-foreground">File Access</h3>
        <p className="text-xs text-muted-foreground mt-1">
          Manage filesystem handles granted to skills. Revoke or revalidate permissions as needed.
        </p>
      </div>

      {error && (
        <div className="text-xs text-destructive bg-destructive/10 rounded-md p-3">{error}</div>
      )}

      {handles.length === 0 ? (
        <div className="text-sm text-muted-foreground text-center py-8">
          No filesystem handles registered. Handles are created when skills request file or
          directory access.
        </div>
      ) : (
        <div className="space-y-3">
          {handles.map((handle) => {
            const permStatus = handlePermissionStatuses[handle.id] ?? 'unknown';

            return (
              <div
                key={handle.id}
                className="border border-border rounded-lg p-4 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-medium text-foreground">{handle.name}</span>
                    <span
                      className={cn(
                        'px-1.5 py-0.5 rounded text-[10px] font-medium',
                        KIND_COLORS[handle.kind] ?? 'bg-muted text-muted-foreground',
                      )}
                    >
                      {handle.kind}
                    </span>
                    <span
                      className={cn(
                        'px-1.5 py-0.5 rounded text-[10px] font-medium',
                        PERMISSION_COLORS[permStatus],
                      )}
                    >
                      {PERMISSION_LABELS[permStatus]}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => void revalidateHandle(handle.id)}
                      className="px-2 py-1 text-xs font-medium border border-input rounded-md hover:bg-muted"
                    >
                      Revalidate
                    </button>
                    <button
                      onClick={() => void revokeHandle(handle.id)}
                      className="px-2 py-1 text-xs font-medium text-destructive border border-destructive/30 rounded-md hover:bg-destructive/10"
                    >
                      Revoke
                    </button>
                  </div>
                </div>

                {handle.grantedToSkillIds.length > 0 && (
                  <div className="text-xs text-muted-foreground">
                    Granted to:{' '}
                    {handle.grantedToSkillIds.map((skillId, i) => (
                      <span key={skillId}>
                        {i > 0 && ', '}
                        <span className="font-mono">{skillId}</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
