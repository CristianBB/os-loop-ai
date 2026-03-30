import { describe, it, expect } from 'vitest';
import {
  isValidTransition,
  isTerminalStatus,
  isActiveStatus,
  TERMINAL_STATUSES,
  ACTIVE_STATUSES,
} from '@/lib/workspace-run/workspace-run-state-machine';
import type { WorkspaceRunStatus } from '@/types/workspace-run';

const ALL_STATUSES: WorkspaceRunStatus[] = [
  'queued',
  'running',
  'waiting_user_input',
  'waiting_approval',
  'waiting_bridge_job',
  'paused',
  'completed',
  'failed',
  'cancelled',
  'recovering',
];

describe('workspace-run-state-machine', () => {
  describe('isTerminalStatus', () => {
    it('completed, failed, cancelled are terminal', () => {
      expect(isTerminalStatus('completed')).toBe(true);
      expect(isTerminalStatus('failed')).toBe(true);
      expect(isTerminalStatus('cancelled')).toBe(true);
    });

    it('non-terminal statuses return false', () => {
      const nonTerminal: WorkspaceRunStatus[] = [
        'queued', 'running', 'waiting_user_input', 'waiting_approval',
        'waiting_bridge_job', 'paused', 'recovering',
      ];
      for (const s of nonTerminal) {
        expect(isTerminalStatus(s)).toBe(false);
      }
    });
  });

  describe('isActiveStatus', () => {
    it('returns true for all non-terminal statuses', () => {
      const active: WorkspaceRunStatus[] = [
        'queued', 'running', 'waiting_user_input', 'waiting_approval',
        'waiting_bridge_job', 'paused', 'recovering',
      ];
      for (const s of active) {
        expect(isActiveStatus(s)).toBe(true);
      }
    });

    it('returns false for terminal statuses', () => {
      expect(isActiveStatus('completed')).toBe(false);
      expect(isActiveStatus('failed')).toBe(false);
      expect(isActiveStatus('cancelled')).toBe(false);
    });
  });

  describe('TERMINAL_STATUSES / ACTIVE_STATUSES', () => {
    it('terminal + active = all statuses', () => {
      const combined = new Set([...TERMINAL_STATUSES, ...ACTIVE_STATUSES]);
      expect(combined.size).toBe(ALL_STATUSES.length);
      for (const s of ALL_STATUSES) {
        expect(combined.has(s)).toBe(true);
      }
    });

    it('no overlap between terminal and active', () => {
      for (const t of TERMINAL_STATUSES) {
        expect(ACTIVE_STATUSES).not.toContain(t);
      }
    });
  });

  describe('isValidTransition', () => {
    // queued transitions
    it('queued -> running is valid', () => {
      expect(isValidTransition('queued', 'running')).toBe(true);
    });
    it('queued -> cancelled is valid', () => {
      expect(isValidTransition('queued', 'cancelled')).toBe(true);
    });
    it('queued -> failed is valid', () => {
      expect(isValidTransition('queued', 'failed')).toBe(true);
    });
    it('queued -> completed is invalid', () => {
      expect(isValidTransition('queued', 'completed')).toBe(false);
    });
    it('queued -> paused is invalid', () => {
      expect(isValidTransition('queued', 'paused')).toBe(false);
    });

    // running transitions
    it.each([
      'waiting_user_input', 'waiting_approval', 'waiting_bridge_job',
      'paused', 'completed', 'failed', 'cancelled', 'recovering',
    ] as WorkspaceRunStatus[])('running -> %s is valid', (to) => {
      expect(isValidTransition('running', to)).toBe(true);
    });
    it('running -> queued is invalid', () => {
      expect(isValidTransition('running', 'queued')).toBe(false);
    });

    // waiting_* transitions
    for (const waiting of ['waiting_user_input', 'waiting_approval', 'waiting_bridge_job'] as WorkspaceRunStatus[]) {
      it(`${waiting} -> running is valid`, () => {
        expect(isValidTransition(waiting, 'running')).toBe(true);
      });
      it(`${waiting} -> cancelled is valid`, () => {
        expect(isValidTransition(waiting, 'cancelled')).toBe(true);
      });
      it(`${waiting} -> failed is valid`, () => {
        expect(isValidTransition(waiting, 'failed')).toBe(true);
      });
      it(`${waiting} -> recovering is valid`, () => {
        expect(isValidTransition(waiting, 'recovering')).toBe(true);
      });
      it(`${waiting} -> completed is invalid`, () => {
        expect(isValidTransition(waiting, 'completed')).toBe(false);
      });
    }

    // paused transitions
    it('paused -> running is valid', () => {
      expect(isValidTransition('paused', 'running')).toBe(true);
    });
    it('paused -> cancelled is valid', () => {
      expect(isValidTransition('paused', 'cancelled')).toBe(true);
    });
    it('paused -> failed is valid', () => {
      expect(isValidTransition('paused', 'failed')).toBe(true);
    });
    it('paused -> recovering is valid', () => {
      expect(isValidTransition('paused', 'recovering')).toBe(true);
    });
    it('paused -> completed is invalid', () => {
      expect(isValidTransition('paused', 'completed')).toBe(false);
    });

    // recovering transitions
    it('recovering -> running is valid', () => {
      expect(isValidTransition('recovering', 'running')).toBe(true);
    });
    it('recovering -> failed is valid', () => {
      expect(isValidTransition('recovering', 'failed')).toBe(true);
    });
    it('recovering -> cancelled is valid', () => {
      expect(isValidTransition('recovering', 'cancelled')).toBe(true);
    });
    it('recovering -> completed is invalid', () => {
      expect(isValidTransition('recovering', 'completed')).toBe(false);
    });

    // terminal states: no transitions out
    for (const terminal of ['completed', 'failed', 'cancelled'] as WorkspaceRunStatus[]) {
      it(`${terminal} -> any is invalid`, () => {
        for (const to of ALL_STATUSES) {
          if (to === terminal) continue;
          expect(isValidTransition(terminal, to)).toBe(false);
        }
      });
    }

    // self-transition is invalid
    it('self-transition is invalid for all statuses', () => {
      for (const s of ALL_STATUSES) {
        expect(isValidTransition(s, s)).toBe(false);
      }
    });
  });
});
