import { describe, it, expect, beforeEach } from 'vitest';
import { createThinkingSummaryEmitter } from '@/lib/runtime/thinking-summary-emitter';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { RuntimeEvent, UUIDv7, IsoDateString, ThinkingUpdatedPayload } from '@/types';
import { makeSequentialIdGen, makeTimestampGen } from './runtime-test-helpers';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';

describe('ThinkingSummaryEmitter', () => {
  let bus: RuntimeEventBus;
  let events: RuntimeEvent[];
  let idGen: () => UUIDv7;
  let tsGen: () => IsoDateString;
  const runId = '01942e8f-8e3a-7000-8000-000000000099' as UUIDv7;

  beforeEach(() => {
    idGen = makeSequentialIdGen();
    tsGen = makeTimestampGen();
    bus = createRuntimeEventBus({ idGen, tsGen });
    events = [];
    bus.subscribeAll((e) => events.push(e));
  });

  it('emitThinkingStarted emits thinking.started event', () => {
    const emitter = createThinkingSummaryEmitter({ eventBus: bus, runId, idGen, tsGen });
    emitter.emitThinkingStarted();

    expect(events).toHaveLength(1);
    expect(events[0].type).toBe('thinking.started');
    expect(events[0].runId).toBe(runId);
  });

  it('emitThinkingUpdate emits thinking.updated with safe summary', () => {
    const emitter = createThinkingSummaryEmitter({ eventBus: bus, runId, idGen, tsGen });
    emitter.emitThinkingUpdate('Analyzing the user request');

    expect(events).toHaveLength(1);
    expect(events[0].type).toBe('thinking.updated');
    expect((events[0].payload as ThinkingUpdatedPayload).summary).toBe(
      'Analyzing the user request',
    );
  });

  it('emitThinkingCompleted emits thinking.completed event', () => {
    const emitter = createThinkingSummaryEmitter({ eventBus: bus, runId, idGen, tsGen });
    emitter.emitThinkingCompleted();

    expect(events).toHaveLength(1);
    expect(events[0].type).toBe('thinking.completed');
  });

  it('sanitizes summaries containing sensitive patterns', () => {
    const emitter = createThinkingSummaryEmitter({
      eventBus: bus,
      runId,
      idGen,
      tsGen,
      sensitivePatterns: ['SECRET_KEY_123', 'internal_prompt_text'],
    });

    emitter.emitThinkingUpdate('Found SECRET_KEY_123 in the context');

    expect(events).toHaveLength(1);
    const payload = events[0].payload as ThinkingUpdatedPayload;
    expect(payload.summary).not.toContain('SECRET_KEY_123');
    expect(payload.summary).toContain('[internal reasoning]');
  });

  it('truncates long summaries to 200 characters', () => {
    const emitter = createThinkingSummaryEmitter({ eventBus: bus, runId, idGen, tsGen });
    const longSummary = 'A'.repeat(300);
    emitter.emitThinkingUpdate(longSummary);

    expect(events).toHaveLength(1);
    const payload = events[0].payload as ThinkingUpdatedPayload;
    expect(payload.summary.length).toBeLessThanOrEqual(200);
  });

  it('event bus subscribers receive the sanitized events', () => {
    const typedEvents: RuntimeEvent[] = [];
    bus.subscribe('thinking.updated', (e) => typedEvents.push(e));

    const emitter = createThinkingSummaryEmitter({
      eventBus: bus,
      runId,
      idGen,
      tsGen,
      sensitivePatterns: ['hidden_data'],
    });

    emitter.emitThinkingUpdate('Processing hidden_data for analysis');

    expect(typedEvents).toHaveLength(1);
    const payload = typedEvents[0].payload as ThinkingUpdatedPayload;
    expect(payload.summary).not.toContain('hidden_data');
  });
});
