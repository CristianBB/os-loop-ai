import { describe, it, expect } from 'vitest';
import type { VoiceSessionState } from '@/types';
import {
  VOICE_TRANSITIONS,
  isValidTransition,
  assertTransition,
} from '@/lib/voice/voice-state-machine';

const ALL_STATES: VoiceSessionState[] = [
  'idle',
  'listening',
  'transcribing',
  'thinking',
  'tool_activity',
  'speaking',
  'interrupted',
  'failed',
];

describe('Voice state machine', () => {
  describe('VOICE_TRANSITIONS', () => {
    it('defines transitions for all 8 states', () => {
      expect(Object.keys(VOICE_TRANSITIONS)).toHaveLength(8);
      for (const state of ALL_STATES) {
        expect(VOICE_TRANSITIONS[state]).toBeDefined();
      }
    });
  });

  describe('valid transitions', () => {
    const expected: Record<VoiceSessionState, VoiceSessionState[]> = {
      idle: ['listening', 'failed'],
      listening: ['transcribing', 'interrupted', 'failed', 'idle'],
      transcribing: ['thinking', 'failed', 'idle'],
      thinking: ['tool_activity', 'speaking', 'failed', 'interrupted'],
      tool_activity: ['thinking', 'speaking', 'failed', 'interrupted'],
      speaking: ['listening', 'idle', 'interrupted', 'failed'],
      interrupted: ['idle', 'listening', 'failed'],
      failed: ['idle'],
    };

    for (const from of ALL_STATES) {
      for (const to of expected[from]) {
        it(`allows ${from} → ${to}`, () => {
          expect(isValidTransition(from, to)).toBe(true);
          expect(() => assertTransition(from, to)).not.toThrow();
        });
      }
    }
  });

  describe('invalid transitions', () => {
    const expected: Record<VoiceSessionState, VoiceSessionState[]> = {
      idle: ['listening', 'failed'],
      listening: ['transcribing', 'interrupted', 'failed', 'idle'],
      transcribing: ['thinking', 'failed', 'idle'],
      thinking: ['tool_activity', 'speaking', 'failed', 'interrupted'],
      tool_activity: ['thinking', 'speaking', 'failed', 'interrupted'],
      speaking: ['listening', 'idle', 'interrupted', 'failed'],
      interrupted: ['idle', 'listening', 'failed'],
      failed: ['idle'],
    };

    for (const from of ALL_STATES) {
      const validTargets = new Set(expected[from]);
      const invalidTargets = ALL_STATES.filter((s) => !validTargets.has(s) && s !== from);
      for (const to of invalidTargets) {
        it(`rejects ${from} → ${to}`, () => {
          expect(isValidTransition(from, to)).toBe(false);
          expect(() => assertTransition(from, to)).toThrow();
        });
      }
    }
  });

  describe('self-transitions', () => {
    for (const state of ALL_STATES) {
      it(`rejects ${state} → ${state}`, () => {
        expect(isValidTransition(state, state)).toBe(false);
      });
    }
  });
});
