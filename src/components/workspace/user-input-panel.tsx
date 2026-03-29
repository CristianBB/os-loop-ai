'use client';

import { useState } from 'react';
import type { UUIDv7 } from '@/types';
import type { UserInputRequest } from '@/types/workspace-run';

interface UserInputPanelProps {
  requests: UserInputRequest[];
  onAnswer: (id: UUIDv7, response: Record<string, unknown>) => void;
  onCancel: (id: UUIDv7) => void;
}

export function UserInputPanel({ requests, onAnswer, onCancel }: UserInputPanelProps) {
  const pending = requests.filter((r) => r.status === 'pending');

  if (pending.length === 0) return null;

  return (
    <div data-testid="user-input-panel" className="space-y-3">
      <h2 className="text-sm font-medium">Pending Input Requests</h2>
      {pending.map((req) => (
        <UserInputItem key={req.id} request={req} onAnswer={onAnswer} onCancel={onCancel} />
      ))}
    </div>
  );
}

function UserInputItem({
  request,
  onAnswer,
  onCancel,
}: {
  request: UserInputRequest;
  onAnswer: (id: UUIDv7, response: Record<string, unknown>) => void;
  onCancel: (id: UUIDv7) => void;
}) {
  const [value, setValue] = useState('');

  return (
    <div data-testid="user-input-item" className="rounded-lg border bg-card p-4 space-y-2">
      <h3 className="text-sm font-medium">{request.title}</h3>
      <p className="text-xs text-muted-foreground">{request.message}</p>
      <input
        type="text"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        className="w-full rounded-md border bg-background px-3 py-1.5 text-sm"
        placeholder="Enter your response..."
      />
      <div className="flex items-center gap-2">
        <button
          onClick={() => onAnswer(request.id, { value })}
          disabled={!value.trim()}
          className="rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50"
        >
          Answer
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
