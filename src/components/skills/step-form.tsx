'use client';

import { useState } from 'react';
import type { SkillStep } from '@/types';

export function StepForm({
  step,
  onChange,
}: {
  step: SkillStep;
  onChange: (updated: SkillStep) => void;
}) {
  switch (step.type) {
    case 'tool_call':
      return <ToolCallForm step={step} onChange={onChange} />;
    case 'llm_call':
      return <LlmCallForm step={step} onChange={onChange} />;
    case 'condition':
      return <ConditionForm step={step} onChange={onChange} />;
    case 'loop':
      return <LoopForm step={step} onChange={onChange} />;
    case 'invoke_skill':
      return <InvokeSkillForm step={step} onChange={onChange} />;
    case 'return':
      return <ReturnForm step={step} onChange={onChange} />;
  }
}

function ToolCallForm({ step, onChange }: { step: Extract<SkillStep, { type: 'tool_call' }>; onChange: (s: SkillStep) => void }) {
  const [toolId, setToolId] = useState(step.toolId);
  const [args, setArgs] = useState(JSON.stringify(step.args, null, 2));

  return (
    <div className="space-y-2">
      <div>
        <label htmlFor="step-tool-id" className="block text-xs font-medium">Tool ID</label>
        <input id="step-tool-id" type="text" value={toolId} onChange={(e) => setToolId(e.target.value)}
          onBlur={() => onChange({ ...step, toolId })}
          className="mt-0.5 w-full rounded border border-input bg-background px-2 py-1 text-xs" />
      </div>
      <div>
        <label htmlFor="step-tool-args" className="block text-xs font-medium">Args</label>
        <textarea id="step-tool-args" value={args} onChange={(e) => setArgs(e.target.value)}
          onBlur={() => { try { onChange({ ...step, toolId, args: JSON.parse(args) }); } catch { /* keep */ } }}
          className="mt-0.5 w-full rounded border border-input bg-background px-2 py-1 font-mono text-xs" rows={3} />
      </div>
    </div>
  );
}

function LlmCallForm({ step, onChange }: { step: Extract<SkillStep, { type: 'llm_call' }>; onChange: (s: SkillStep) => void }) {
  const [prompt, setPrompt] = useState(step.prompt);
  const [model, setModel] = useState(step.model ?? '');
  const [temp, setTemp] = useState(step.temperature?.toString() ?? '');

  return (
    <div className="space-y-2">
      <div>
        <label htmlFor="step-prompt" className="block text-xs font-medium">Prompt</label>
        <textarea id="step-prompt" value={prompt} onChange={(e) => setPrompt(e.target.value)}
          onBlur={() => onChange({ ...step, prompt })}
          className="mt-0.5 w-full rounded border border-input bg-background px-2 py-1 text-xs" rows={3} />
      </div>
      <div>
        <label htmlFor="step-model" className="block text-xs font-medium">Model</label>
        <input id="step-model" type="text" value={model} onChange={(e) => setModel(e.target.value)}
          onBlur={() => onChange({ ...step, model: model || null })}
          className="mt-0.5 w-full rounded border border-input bg-background px-2 py-1 text-xs" />
      </div>
      <div>
        <label htmlFor="step-temperature" className="block text-xs font-medium">Temperature</label>
        <input id="step-temperature" type="number" step="0.1" min="0" max="2" value={temp}
          onChange={(e) => setTemp(e.target.value)}
          onBlur={() => onChange({ ...step, temperature: temp ? parseFloat(temp) : null })}
          className="mt-0.5 w-full rounded border border-input bg-background px-2 py-1 text-xs" />
      </div>
    </div>
  );
}

function ConditionForm({ step, onChange }: { step: Extract<SkillStep, { type: 'condition' }>; onChange: (s: SkillStep) => void }) {
  const [expression, setExpression] = useState(step.expression);

  return (
    <div className="space-y-2">
      <div>
        <label htmlFor="step-expression" className="block text-xs font-medium">Expression</label>
        <input id="step-expression" type="text" value={expression} onChange={(e) => setExpression(e.target.value)}
          onBlur={() => onChange({ ...step, expression })}
          className="mt-0.5 w-full rounded border border-input bg-background px-2 py-1 text-xs" />
      </div>
      <div className="text-xs text-muted-foreground">
        If True: {step.ifTrue.length} step(s) | If False: {step.ifFalse.length} step(s)
      </div>
    </div>
  );
}

function LoopForm({ step, onChange }: { step: Extract<SkillStep, { type: 'loop' }>; onChange: (s: SkillStep) => void }) {
  const [collection, setCollection] = useState(step.collection);
  const [itemVar, setItemVar] = useState(step.itemVar);

  return (
    <div className="space-y-2">
      <div>
        <label htmlFor="step-collection" className="block text-xs font-medium">Collection</label>
        <input id="step-collection" type="text" value={collection} onChange={(e) => setCollection(e.target.value)}
          onBlur={() => onChange({ ...step, collection })}
          className="mt-0.5 w-full rounded border border-input bg-background px-2 py-1 text-xs" />
      </div>
      <div>
        <label htmlFor="step-item-var" className="block text-xs font-medium">Item Variable</label>
        <input id="step-item-var" type="text" value={itemVar} onChange={(e) => setItemVar(e.target.value)}
          onBlur={() => onChange({ ...step, itemVar })}
          className="mt-0.5 w-full rounded border border-input bg-background px-2 py-1 text-xs" />
      </div>
      <div className="text-xs text-muted-foreground">
        Body: {step.body.length} step(s) | Max iterations: {step.maxIterations ?? 'unlimited'}
      </div>
    </div>
  );
}

function InvokeSkillForm({ step, onChange }: { step: Extract<SkillStep, { type: 'invoke_skill' }>; onChange: (s: SkillStep) => void }) {
  const [skillId, setSkillId] = useState(step.skillId);
  const [args, setArgs] = useState(JSON.stringify(step.args, null, 2));

  return (
    <div className="space-y-2">
      <div>
        <label htmlFor="step-skill-id" className="block text-xs font-medium">Skill ID</label>
        <input id="step-skill-id" type="text" value={skillId} onChange={(e) => setSkillId(e.target.value)}
          onBlur={() => onChange({ ...step, skillId })}
          className="mt-0.5 w-full rounded border border-input bg-background px-2 py-1 text-xs" />
      </div>
      <div>
        <label htmlFor="step-invoke-args" className="block text-xs font-medium">Args</label>
        <textarea id="step-invoke-args" value={args} onChange={(e) => setArgs(e.target.value)}
          onBlur={() => { try { onChange({ ...step, skillId, args: JSON.parse(args) }); } catch { /* keep */ } }}
          className="mt-0.5 w-full rounded border border-input bg-background px-2 py-1 font-mono text-xs" rows={3} />
      </div>
    </div>
  );
}

function ReturnForm({ step, onChange }: { step: Extract<SkillStep, { type: 'return' }>; onChange: (s: SkillStep) => void }) {
  const [value, setValue] = useState(JSON.stringify(step.value, null, 2));

  return (
    <div>
      <label htmlFor="step-return-value" className="block text-xs font-medium">Return Value</label>
      <textarea id="step-return-value" value={value} onChange={(e) => setValue(e.target.value)}
        onBlur={() => { try { onChange({ ...step, value: JSON.parse(value) }); } catch { onChange({ ...step, value }); } }}
        className="mt-0.5 w-full rounded border border-input bg-background px-2 py-1 font-mono text-xs" rows={2} />
    </div>
  );
}
