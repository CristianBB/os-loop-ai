'use client';

import { useState } from 'react';
import type { SkillManifest, SkillPermission } from '@/types';
import { Button } from '@/components/ui/button';

export function ManifestEditor({
  manifest,
  onChange,
}: {
  manifest: Partial<SkillManifest>;
  onChange: (updated: Partial<SkillManifest>) => void;
}) {
  const [capText, setCapText] = useState(
    (manifest.capabilities ?? []).join(', '),
  );
  const [inputSchemaText, setInputSchemaText] = useState(
    manifest.inputSchema ? JSON.stringify(manifest.inputSchema, null, 2) : '',
  );
  const [outputSchemaText, setOutputSchemaText] = useState(
    manifest.outputSchema ? JSON.stringify(manifest.outputSchema, null, 2) : '',
  );
  const [compatText, setCompatText] = useState(
    (manifest.compatibilityRequirements ?? []).join(', '),
  );

  function handleCapabilitiesBlur() {
    const caps = capText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    onChange({ ...manifest, capabilities: caps });
  }

  function handleInputSchemaBlur() {
    try {
      const parsed = inputSchemaText.trim() ? JSON.parse(inputSchemaText) : undefined;
      onChange({ ...manifest, inputSchema: parsed });
    } catch {
      // keep current value on parse error
    }
  }

  function handleOutputSchemaBlur() {
    try {
      const parsed = outputSchemaText.trim() ? JSON.parse(outputSchemaText) : undefined;
      onChange({ ...manifest, outputSchema: parsed });
    } catch {
      // keep current value on parse error
    }
  }

  function handleCompatBlur() {
    const reqs = compatText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    onChange({ ...manifest, compatibilityRequirements: reqs });
  }

  function addPermission() {
    const perms = [...(manifest.permissions ?? [])];
    perms.push({ kind: 'network', scope: '', description: '' });
    onChange({ ...manifest, permissions: perms });
  }

  function removePermission(index: number) {
    const perms = [...(manifest.permissions ?? [])];
    perms.splice(index, 1);
    onChange({ ...manifest, permissions: perms });
  }

  function updatePermission(index: number, field: keyof SkillPermission, value: string) {
    const perms = [...(manifest.permissions ?? [])];
    perms[index] = { ...perms[index], [field]: value };
    onChange({ ...manifest, permissions: perms });
  }

  return (
    <div className="space-y-4">
      <div>
        <label htmlFor="manifest-capabilities" className="block text-xs font-medium">
          Capabilities
        </label>
        <input
          id="manifest-capabilities"
          type="text"
          value={capText}
          onChange={(e) => setCapText(e.target.value)}
          onBlur={handleCapabilitiesBlur}
          className="mt-1 w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm"
          placeholder="search, summarize, generate"
        />
      </div>

      <div>
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium">Permissions</span>
          <Button type="button" variant="ghost" size="sm" onClick={addPermission}>
            Add
          </Button>
        </div>
        {(manifest.permissions ?? []).map((perm, i) => (
          <div key={i} className="mt-1 flex items-center gap-2 text-xs">
            <select
              value={perm.kind}
              onChange={(e) => updatePermission(i, 'kind', e.target.value as SkillPermission['kind'])}
              className="rounded border border-input bg-background px-2 py-1"
            >
              <option value="network">network</option>
              <option value="storage">storage</option>
              <option value="vault">vault</option>
              <option value="conversation">conversation</option>
              <option value="llm">llm</option>
              <option value="browser">browser</option>
              <option value="wasm">wasm</option>
            </select>
            <input
              value={perm.scope}
              onChange={(e) => updatePermission(i, 'scope', e.target.value)}
              className="flex-1 rounded border border-input bg-background px-2 py-1"
              placeholder="scope"
            />
            <input
              value={perm.description}
              onChange={(e) => updatePermission(i, 'description', e.target.value)}
              className="flex-1 rounded border border-input bg-background px-2 py-1"
              placeholder="description"
            />
            <Button type="button" variant="ghost" size="sm" onClick={() => removePermission(i)}>
              Remove
            </Button>
          </div>
        ))}
      </div>

      <div>
        <label htmlFor="manifest-input-schema" className="block text-xs font-medium">
          Input Schema
        </label>
        <textarea
          id="manifest-input-schema"
          value={inputSchemaText}
          onChange={(e) => setInputSchemaText(e.target.value)}
          onBlur={handleInputSchemaBlur}
          className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-xs"
          rows={4}
          placeholder='{"type": "object", "properties": {}}'
        />
      </div>

      <div>
        <label htmlFor="manifest-output-schema" className="block text-xs font-medium">
          Output Schema
        </label>
        <textarea
          id="manifest-output-schema"
          value={outputSchemaText}
          onChange={(e) => setOutputSchemaText(e.target.value)}
          onBlur={handleOutputSchemaBlur}
          className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-xs"
          rows={4}
          placeholder='{"type": "object", "properties": {}}'
        />
      </div>

      <div>
        <label htmlFor="manifest-compat" className="block text-xs font-medium">
          Compatibility Requirements
        </label>
        <input
          id="manifest-compat"
          type="text"
          value={compatText}
          onChange={(e) => setCompatText(e.target.value)}
          onBlur={handleCompatBlur}
          className="mt-1 w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm"
          placeholder="web-crypto, indexeddb"
        />
      </div>
    </div>
  );
}
