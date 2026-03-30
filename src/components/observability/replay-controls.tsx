'use client';

import { useObservabilityStore } from '@/stores/observability-store-context';
import { cn } from '@/lib/ui/cn';

export function ReplayControls({ className }: { className?: string }) {
  const replayTimeline = useObservabilityStore((s) => s.replayTimeline);
  const replayPosition = useObservabilityStore((s) => s.replayPosition);
  const isReplaying = useObservabilityStore((s) => s.isReplaying);
  const replaySpeed = useObservabilityStore((s) => s.replaySpeed);
  const stepForward = useObservabilityStore((s) => s.stepReplayForward);
  const stepBackward = useObservabilityStore((s) => s.stepReplayBackward);
  const toggleAutoPlay = useObservabilityStore((s) => s.toggleAutoPlay);
  const seekReplay = useObservabilityStore((s) => s.seekReplay);
  const setReplaySpeed = useObservabilityStore((s) => s.setReplaySpeed);

  if (!replayTimeline) return null;

  const eventCount = replayTimeline.eventCount;

  return (
    <div className={cn('flex items-center gap-3 border-t border-border px-4 py-3', className)}>
      <button
        data-testid="replay-step-backward"
        onClick={stepBackward}
        className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-accent-foreground"
        aria-label="Step backward"
      >
        <StepBackIcon className="h-4 w-4" />
      </button>

      <button
        data-testid="replay-play-pause"
        onClick={toggleAutoPlay}
        className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-accent-foreground"
        aria-label={isReplaying ? 'Pause' : 'Play'}
      >
        {isReplaying ? <PauseIcon className="h-4 w-4" /> : <PlayIcon className="h-4 w-4" />}
      </button>

      <button
        data-testid="replay-step-forward"
        onClick={stepForward}
        className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-accent-foreground"
        aria-label="Step forward"
      >
        <StepForwardIcon className="h-4 w-4" />
      </button>

      <input
        type="range"
        min={0}
        max={eventCount - 1}
        value={replayPosition}
        onChange={(e) => seekReplay(Number(e.target.value))}
        className="flex-1"
        aria-label="Seek replay"
      />

      <span className="whitespace-nowrap text-xs text-muted-foreground">
        Event {replayPosition + 1} of {eventCount}
      </span>

      <select
        value={replaySpeed}
        onChange={(e) => setReplaySpeed(Number(e.target.value))}
        className="rounded border border-border bg-background px-2 py-1 text-xs"
        aria-label="Replay speed"
      >
        <option value={1}>1x</option>
        <option value={2}>2x</option>
        <option value={4}>4x</option>
      </select>
    </div>
  );
}

// ─── Icons ───

function PlayIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <polygon points="6 3 20 12 6 21 6 3" />
    </svg>
  );
}

function PauseIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <rect x="14" y="4" width="4" height="16" rx="1" />
      <rect x="6" y="4" width="4" height="16" rx="1" />
    </svg>
  );
}

function StepBackIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <line x1="5" y1="4" x2="5" y2="20" />
      <polygon points="19 20 9 12 19 4 19 20" />
    </svg>
  );
}

function StepForwardIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <line x1="19" y1="4" x2="19" y2="20" />
      <polygon points="5 4 15 12 5 20 5 4" />
    </svg>
  );
}
