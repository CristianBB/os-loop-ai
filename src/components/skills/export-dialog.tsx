'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';

export function ExportDialog({
  open,
  onClose,
  json,
}: {
  open: boolean;
  onClose: () => void;
  json: string;
}) {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  async function handleCopy() {
    await navigator.clipboard.writeText(json);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" role="dialog" aria-modal="true">
      <div className="w-full max-w-lg rounded-lg bg-background p-6 shadow-lg">
        <h2 className="text-lg font-semibold">Export Skill</h2>
        <div className="mt-4">
          <pre className="max-h-80 overflow-auto rounded-md border bg-muted p-3 font-mono text-xs">
            {json}
          </pre>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Close</Button>
          <Button variant="outline" onClick={handleCopy}>
            {copied ? 'Copied!' : 'Copy'}
          </Button>
        </div>
      </div>
    </div>
  );
}
