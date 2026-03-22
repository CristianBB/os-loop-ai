'use client';

import { useState } from 'react';
import type { SkillStep, SkillStepType } from '@/types';
import { StepForm } from './step-form';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/ui/cn';

const STEP_TYPES: SkillStepType[] = [
  'tool_call',
  'llm_call',
  'condition',
  'loop',
  'invoke_skill',
  'return',
];

function createDefaultStep(type: SkillStepType): SkillStep {
  switch (type) {
    case 'tool_call':
      return { type: 'tool_call', toolId: '', args: {} };
    case 'llm_call':
      return { type: 'llm_call', prompt: '', model: null, temperature: null };
    case 'condition':
      return { type: 'condition', expression: '', ifTrue: [], ifFalse: [] };
    case 'loop':
      return { type: 'loop', collection: '', itemVar: '$item', body: [], maxIterations: 100 };
    case 'invoke_skill':
      return { type: 'invoke_skill', skillId: '', args: {} };
    case 'return':
      return { type: 'return', value: null };
  }
}

export function StepsEditor({
  steps,
  onChange,
  className,
}: {
  steps: SkillStep[];
  onChange: (updated: SkillStep[]) => void;
  className?: string;
}) {
  const [showTypeMenu, setShowTypeMenu] = useState(false);

  function addStep(type: SkillStepType) {
    onChange([...steps, createDefaultStep(type)]);
    setShowTypeMenu(false);
  }

  function removeStep(index: number) {
    const updated = [...steps];
    updated.splice(index, 1);
    onChange(updated);
  }

  function updateStep(index: number, updated: SkillStep) {
    const newSteps = [...steps];
    newSteps[index] = updated;
    onChange(newSteps);
  }

  return (
    <div className={cn('space-y-3', className)}>
      {steps.map((step, i) => (
        <div key={i} className="rounded-lg border p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-muted-foreground">
              {step.type}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => removeStep(i)}
              aria-label="Remove"
            >
              Remove
            </Button>
          </div>
          <StepForm step={step} onChange={(updated) => updateStep(i, updated)} />
        </div>
      ))}

      <div className="relative">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setShowTypeMenu(!showTypeMenu)}
          aria-label="Add Step"
        >
          Add Step
        </Button>
        {showTypeMenu && (
          <div className="absolute left-0 top-full z-10 mt-1 rounded-md border bg-background shadow-md">
            {STEP_TYPES.map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => addStep(type)}
                className="block w-full px-4 py-2 text-left text-sm hover:bg-accent"
              >
                {type}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
