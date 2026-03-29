'use client';

import { useState } from 'react';
import type { UUIDv7 } from '@/types';
import type { UserInputRequest } from '@/types/workspace-run';
import { GateDecisionPanel } from './gate-decision-panel';

// ---------------------------------------------------------------------------
// Schema detection
// ---------------------------------------------------------------------------

function isGateDecisionSchema(schema: Record<string, unknown>): boolean {
  const properties = schema.properties as Record<string, unknown> | undefined;
  if (!properties) return false;

  const decision = properties.decision as Record<string, unknown> | undefined;
  if (!decision) return false;

  const enumValues = decision.enum as string[] | undefined;
  if (!Array.isArray(enumValues)) return false;

  return enumValues.includes('approve') && enumValues.includes('reject');
}

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

interface StudioInputPanelProps {
  requests: UserInputRequest[];
  onAnswer: (id: UUIDv7, response: Record<string, unknown>) => void;
  onCancel: (id: UUIDv7) => void;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function StudioInputPanel({ requests, onAnswer, onCancel }: StudioInputPanelProps) {
  const pending = requests.filter((r) => r.status === 'pending');
  if (pending.length === 0) return null;

  return (
    <div data-testid="studio-input-panel" className="space-y-3">
      <h2 className="text-sm font-medium">Pending Input</h2>
      {pending.map((req) =>
        isGateDecisionSchema(req.inputSchema) ? (
          <GateDecisionPanel key={req.id} request={req} onAnswer={onAnswer} onCancel={onCancel} />
        ) : (
          <FallbackInputPanel key={req.id} request={req} onAnswer={onAnswer} onCancel={onCancel} />
        ),
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Fallback: generic schema-driven input
// ---------------------------------------------------------------------------

function FallbackInputPanel({
  request,
  onAnswer,
  onCancel,
}: {
  request: UserInputRequest;
  onAnswer: (id: UUIDv7, response: Record<string, unknown>) => void;
  onCancel: (id: UUIDv7) => void;
}) {
  const [values, setValues] = useState<Record<string, string>>({});

  const properties = (request.inputSchema.properties ?? {}) as Record<
    string,
    Record<string, unknown>
  >;
  const propertyEntries = Object.entries(properties);

  function handleChange(key: string, val: string) {
    setValues((prev) => ({ ...prev, [key]: val }));
  }

  function handleSubmit() {
    onAnswer(request.id, values);
  }

  return (
    <div data-testid="fallback-input-panel" className="rounded-lg border bg-card p-4 space-y-2">
      <h3 className="text-sm font-medium">{request.title}</h3>
      <p className="text-xs text-muted-foreground">{request.message}</p>

      {propertyEntries.map(([key, prop]) => {
        const enumValues = prop.enum as string[] | undefined;
        const description = (prop.description as string) ?? key;

        return (
          <div key={key}>
            <label className="block text-xs font-medium mb-1">{description}</label>
            {enumValues ? (
              <select
                value={values[key] ?? ''}
                onChange={(e) => handleChange(key, e.target.value)}
                className="w-full rounded-md border bg-background px-3 py-1.5 text-sm"
              >
                <option value="">Select...</option>
                {enumValues.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                value={values[key] ?? ''}
                onChange={(e) => handleChange(key, e.target.value)}
                className="w-full rounded-md border bg-background px-3 py-1.5 text-sm"
                placeholder={description}
              />
            )}
          </div>
        );
      })}

      <div className="flex items-center gap-2 pt-1">
        <button
          onClick={handleSubmit}
          className="rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90 transition-colors"
        >
          Submit
        </button>
        <button
          onClick={() => onCancel(request.id)}
          className="rounded-md border px-3 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted transition-colors"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
