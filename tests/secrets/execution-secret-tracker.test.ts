import { describe, it, expect } from 'vitest';
import { createExecutionSecretTracker } from '@/lib/secrets/execution-secret-tracker';

describe('ExecutionSecretTracker', () => {
  it('returns null for unknown runId', () => {
    const tracker = createExecutionSecretTracker();
    expect(tracker.getRedactionContext('unknown')).toBeNull();
  });

  it('registers and retrieves secrets by runId', () => {
    const tracker = createExecutionSecretTracker();
    const secrets = new Map([['s1', 'val1']]);
    tracker.registerSecrets('run-1', secrets);

    const ctx = tracker.getRedactionContext('run-1');
    expect(ctx).not.toBeNull();
    expect(ctx!.secrets.get('s1')).toBe('val1');
  });

  it('cleanup removes the entry', () => {
    const tracker = createExecutionSecretTracker();
    tracker.registerSecrets('run-1', new Map([['s', 'v']]));
    tracker.cleanup('run-1');
    expect(tracker.getRedactionContext('run-1')).toBeNull();
  });

  it('cleanup on unknown runId does not throw', () => {
    const tracker = createExecutionSecretTracker();
    expect(() => tracker.cleanup('nonexistent')).not.toThrow();
  });

  it('merges secrets when registerSecrets is called twice for same runId', () => {
    const tracker = createExecutionSecretTracker();
    tracker.registerSecrets('run-1', new Map([['a', 'va']]));
    tracker.registerSecrets('run-1', new Map([['b', 'vb']]));

    const ctx = tracker.getRedactionContext('run-1');
    expect(ctx!.secrets.size).toBe(2);
    expect(ctx!.secrets.get('a')).toBe('va');
    expect(ctx!.secrets.get('b')).toBe('vb');
  });

  it('getAllActiveSecrets merges across all tracked runs', () => {
    const tracker = createExecutionSecretTracker();
    tracker.registerSecrets('run-1', new Map([['a', 'va']]));
    tracker.registerSecrets('run-2', new Map([['b', 'vb']]));

    const ctx = tracker.getAllActiveSecrets();
    expect(ctx.secrets.size).toBe(2);
    expect(ctx.secrets.get('a')).toBe('va');
    expect(ctx.secrets.get('b')).toBe('vb');
  });

  it('getAllActiveSecrets returns empty context when no runs tracked', () => {
    const tracker = createExecutionSecretTracker();
    const ctx = tracker.getAllActiveSecrets();
    expect(ctx.secrets.size).toBe(0);
  });
});
