'use client';

import { useState, useMemo } from 'react';
import { Button } from '@/components/ui/button';

interface SourceCodeViewerProps {
  source: string;
  title?: string;
}

export function SourceCodeViewer({ source, title }: SourceCodeViewerProps) {
  const [expanded, setExpanded] = useState(false);
  const lines = useMemo(() => source.split('\n'), [source]);

  return (
    <>
      <details open>
        <summary className="cursor-pointer text-sm font-semibold">
          {title ?? 'Source Code'}
        </summary>
        <div className="relative mt-3">
          <Button
            variant="ghost"
            size="sm"
            className="absolute right-1 top-1 z-10 h-7 px-2 text-xs"
            onClick={() => setExpanded(true)}
            aria-label="Expand"
          >
            Expand
          </Button>
          <pre className="max-h-96 overflow-auto rounded-md border bg-muted/50 py-2 font-mono text-xs leading-relaxed">
            <SourceLines lines={lines} />
          </pre>
        </div>
      </details>

      {expanded && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex h-[90vh] w-[90vw] max-w-6xl flex-col rounded-lg bg-background shadow-lg">
            <div className="flex items-center justify-between border-b px-4 py-3">
              <h2 className="text-sm font-semibold">{title ?? 'Source Code'}</h2>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setExpanded(false)}
                aria-label="Close"
              >
                Close
              </Button>
            </div>
            <pre className="flex-1 overflow-auto px-0 py-2 font-mono text-xs leading-relaxed">
              <SourceLines lines={lines} />
            </pre>
          </div>
        </div>
      )}
    </>
  );
}

function SourceLines({ lines }: { lines: string[] }) {
  const gutterWidth = String(lines.length).length;

  return (
    <table className="w-full border-collapse">
      <tbody>
        {lines.map((line, i) => (
          <tr key={i} className="hover:bg-muted/30">
            <td
              className="select-none border-r border-border pr-3 text-right align-top text-muted-foreground"
              style={{ width: `${gutterWidth + 2}ch`, paddingLeft: '0.75rem' }}
            >
              {i + 1}
            </td>
            <td className="pl-3 whitespace-pre">{line}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
