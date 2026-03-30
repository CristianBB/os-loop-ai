'use client';

import { useState } from 'react';

export function ConfigSchemaEditor({
  schema,
  onChange,
}: {
  schema: Record<string, unknown> | null;
  onChange: (updated: Record<string, unknown> | null) => void;
}) {
  const [text, setText] = useState(schema ? JSON.stringify(schema, null, 2) : '');
  const [parseError, setParseError] = useState('');

  function handleBlur() {
    setParseError('');
    if (!text.trim()) {
      onChange(null);
      return;
    }
    try {
      const parsed = JSON.parse(text);
      onChange(parsed);
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Invalid JSON');
    }
  }

  return (
    <div>
      <label htmlFor="config-schema" className="block text-xs font-medium">
        Config Schema
      </label>
      <textarea
        id="config-schema"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={handleBlur}
        className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-xs"
        rows={6}
        placeholder='{"type": "object", "properties": {}}'
      />
      {parseError && (
        <p className="mt-1 text-xs text-red-600">{parseError}</p>
      )}
    </div>
  );
}
