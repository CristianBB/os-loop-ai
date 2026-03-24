'use client';

import { useState, useCallback } from 'react';

export function ModuleSourceEditor({
  moduleSource,
  onChange,
  className,
}: {
  moduleSource: string;
  onChange: (updated: string) => void;
  className?: string;
}) {
  const [value, setValue] = useState(moduleSource);
  const [lineCount, setLineCount] = useState(() => countLines(moduleSource));

  const handleChange = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const next = e.target.value;
    setValue(next);
    setLineCount(countLines(next));
  }, []);

  const handleBlur = useCallback(() => {
    if (value !== moduleSource) {
      onChange(value);
    }
  }, [value, moduleSource, onChange]);

  return (
    <div className={className}>
      <div className="flex items-center justify-between mb-1">
        <label htmlFor="module-source" className="block text-xs font-medium">
          TypeScript Module
        </label>
        <span className="text-xs text-muted-foreground">
          {lineCount} line{lineCount !== 1 ? 's' : ''}
        </span>
      </div>
      <textarea
        id="module-source"
        value={value}
        onChange={handleChange}
        onBlur={handleBlur}
        className="w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-xs leading-relaxed"
        rows={Math.max(12, Math.min(lineCount + 2, 40))}
        spellCheck={false}
        placeholder={`// Skill module source code\nimport type { SkillContext } from '@conductor/skill-sdk';\n\nexport async function execute(ctx: SkillContext): Promise<unknown> {\n  // ...\n  return null;\n}`}
      />
      <p className="mt-1 text-xs text-muted-foreground">
        Write the skill logic as a TypeScript module. The default export or <code>execute</code> function is the entry point.
      </p>
    </div>
  );
}

function countLines(text: string): number {
  if (!text) return 0;
  return text.split('\n').length;
}
