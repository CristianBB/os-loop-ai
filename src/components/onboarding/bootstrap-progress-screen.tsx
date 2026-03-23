'use client';

import { useOnboardingStore } from '@/stores/onboarding-store-context';
import { Button } from '@/components/ui/button';
import { BOOTSTRAP_STEPS } from '@/lib/onboarding/onboarding-types';

const ASCII_FRAMES = [
  // Steps 0-2: Shell forming
  `  ┌───────┐
  │       │
  └───────┘`,
  // Steps 3-4: Face appears
  `  ┌───────┐
  │ ◠   ◠ │
  │   ▽   │
  └───────┘`,
  // Steps 5-6: Arms extend
  `  ┌───────┐
 ╱│ ◠   ◠ │╲
  │   ▽   │
  └───────┘`,
  // Steps 7-8: Body forms
  `  ┌───────┐
 ╱│ ◠   ◠ │╲
  │   ▽   │
  └───┬───┘
      │`,
  // Steps 9-10: Online / alive
  `  ┌───────┐
 ╱│ ◠   ◠ │╲
  │   ◡   │
  └───┬───┘
    ╱   ╲`,
];

function getAsciiFrame(step: number): string {
  if (step <= 2) return ASCII_FRAMES[0];
  if (step <= 4) return ASCII_FRAMES[1];
  if (step <= 6) return ASCII_FRAMES[2];
  if (step <= 8) return ASCII_FRAMES[3];
  return ASCII_FRAMES[4];
}

function getPhaseLabel(step: number): string {
  if (step <= 2) return 'Initializing core systems';
  if (step <= 4) return 'Establishing identity';
  if (step <= 6) return 'Preparing workspace';
  if (step <= 8) return 'Configuring services';
  return 'Finalizing';
}

interface BootstrapProgressScreenProps {
  completed?: boolean;
  onContinue?: () => void;
}

export function BootstrapProgressScreen({ completed, onContinue }: BootstrapProgressScreenProps = {}) {
  const progress = useOnboardingStore((s) => s.bootstrapProgress);
  const error = useOnboardingStore((s) => s.bootstrapError);
  const retryBootstrap = useOnboardingStore((s) => s.retryBootstrap);

  const currentStep = progress?.step ?? 0;
  const isComplete = completed || (currentStep >= BOOTSTRAP_STEPS.length && !error);

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-background via-background to-accent/10 p-4 sm:p-8">
      <div className="mx-auto max-w-lg space-y-6 motion-safe:animate-[fade-in_500ms_ease-out]">
        <div className="text-center">
          <h2 className="text-2xl font-bold text-foreground mb-2">
            Bringing your agent online
          </h2>
          <p className="text-sm text-muted-foreground">
            Preparing your private workspace
          </p>
        </div>

        <div className="rounded-xl border border-border/50 bg-accent/20 p-6 motion-safe:animate-[pulse-glow_3s_ease-in-out_infinite]">
          <div className="flex justify-center">
            <pre
              className="inline-block text-left font-mono text-primary text-lg leading-tight transition-all duration-700"
              aria-hidden="true"
              data-testid="ascii-bot"
            >
              {getAsciiFrame(isComplete ? BOOTSTRAP_STEPS.length : currentStep)}
            </pre>
          </div>
        </div>

        {!isComplete && (
          <>
            <div
              role="progressbar"
              aria-valuenow={currentStep}
              aria-valuemin={0}
              aria-valuemax={BOOTSTRAP_STEPS.length}
              aria-label="Bootstrap progress"
              data-testid="bootstrap-progress-bar"
              className="h-1 w-full rounded-full bg-accent overflow-hidden"
            >
              <div
                className="h-full bg-primary rounded-full transition-all duration-500 ease-out"
                style={{ width: `${(currentStep / BOOTSTRAP_STEPS.length) * 100}%` }}
              />
            </div>

            <p
              className="text-xs text-muted-foreground uppercase tracking-widest text-center"
              data-testid="bootstrap-phase"
            >
              {getPhaseLabel(currentStep)}
            </p>
          </>
        )}

        <div className="space-y-1" role="list" aria-label="Bootstrap steps" aria-live="polite">
          {BOOTSTRAP_STEPS.map((step, i) => {
            const stepDone = isComplete || i < currentStep;
            const stepActive = !isComplete && i === currentStep;
            return (
              <div
                key={step.id}
                role="listitem"
                className={`flex items-center gap-3 rounded-md px-4 py-1.5 text-xs sm:text-sm transition-all duration-300 ${
                  stepDone
                    ? 'text-foreground'
                    : stepActive
                      ? 'text-foreground bg-accent/40'
                      : 'text-muted-foreground/60'
                }`}
              >
                <span className="w-5 flex items-center justify-center" aria-hidden="true">
                  {stepDone ? (
                    <span className="text-green-500 inline-block motion-safe:animate-[check-pop_300ms_ease-out]">&#10003;</span>
                  ) : stepActive ? (
                    <span className="h-2 w-2 rounded-full bg-primary animate-pulse" />
                  ) : (
                    <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/30" />
                  )}
                </span>
                <span>{step.label}</span>
              </div>
            );
          })}
        </div>

        {isComplete && (
          <div
            className="text-center space-y-4 motion-safe:animate-[scale-in_400ms_ease-out]"
            data-testid="bootstrap-complete"
          >
            <p className="text-sm font-medium text-foreground">Environment ready</p>
            {onContinue && (
              <Button
                size="lg"
                onClick={onContinue}
                className="w-full max-w-xs mx-auto active:scale-[0.98] transition-transform duration-150"
                data-testid="continue-button"
              >
                Continue
              </Button>
            )}
          </div>
        )}

        {error && (
          <div className="space-y-3" data-testid="bootstrap-error" role="alert">
            <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-4 text-sm text-destructive">
              <p className="font-medium mb-1">Something went wrong during setup.</p>
              <p>{error}</p>
            </div>
            <Button
              variant="outline"
              onClick={retryBootstrap}
              className="w-full"
              data-testid="retry-button"
            >
              Try Again
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
