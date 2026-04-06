import type { ToolManifest, UUIDv7, WakeLockPreference } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';
import type { WakeLockManager } from '@/lib/capabilities/wake-lock/wake-lock-manager';

export interface RuntimeAssessLongRunningRiskDeps {
  wakeLockManager: WakeLockManager;
  getWakeLockPreference: () => WakeLockPreference;
  wakeLockAvailable: boolean;
}

type RiskLevel = 'low' | 'medium' | 'high' | 'critical';
type WakeLockRecommendation = 'acquire' | 'skip' | 'ask_user';

export const RUNTIME_ASSESS_LONG_RUNNING_RISK_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-008000000003' as UUIDv7,
  name: 'runtime_assess_long_running_risk',
  description:
    'Assess the risk of a long-running task and get a wake lock recommendation. This is advisory only — it does not acquire wake lock automatically.',
  version: '1.0.0',
  inputSchema: {
    type: 'object',
    properties: {
      expectedDurationMinutes: {
        type: 'number',
        description: 'Expected task duration in minutes',
      },
      taskType: {
        type: 'string',
        enum: ['data_processing', 'file_operations', 'api_calls', 'scheduled_sequence', 'monitoring', 'other'],
        description: 'Category of the long-running task',
      },
      interruptionSensitivity: {
        type: 'string',
        enum: ['low', 'medium', 'high', 'critical'],
        description: 'How damaging an interruption would be to this task',
      },
    },
    required: ['expectedDurationMinutes', 'taskType', 'interruptionSensitivity'],
    additionalProperties: false,
  },
  outputSchema: {
    type: 'object',
    properties: {
      riskLevel: { type: 'string' },
      wakeLockRecommendation: { type: 'string' },
      wakeLockCurrentlyActive: { type: 'boolean' },
      wakeLockAvailable: { type: 'boolean' },
      reasoning: { type: 'string' },
      mitigations: { type: 'array', items: { type: 'string' } },
      resumabilityNote: { type: 'string' },
    },
    required: ['riskLevel', 'wakeLockRecommendation'],
  },
  permissions: [],
  requiredBindings: [],
  networkRequirements: [],
};

function computeRiskLevel(
  durationMinutes: number,
  sensitivity: string,
): RiskLevel {
  if (durationMinutes <= 1 && (sensitivity === 'low' || sensitivity === 'medium')) {
    return 'low';
  }
  if (sensitivity === 'critical' && durationMinutes > 2) {
    return 'critical';
  }
  if (sensitivity === 'high' && durationMinutes > 5) {
    return 'critical';
  }
  if (sensitivity === 'high' && durationMinutes > 2) {
    return 'high';
  }
  if (sensitivity === 'medium' && durationMinutes > 2) {
    return 'medium';
  }
  if (durationMinutes > 10) {
    return 'high';
  }
  if (durationMinutes > 5) {
    return 'medium';
  }
  return 'low';
}

function computeRecommendation(
  riskLevel: RiskLevel,
  preference: WakeLockPreference,
  available: boolean,
): WakeLockRecommendation {
  if (!available) return 'skip';
  if (preference === 'never') return 'skip';
  if (preference === 'allow_agent') return 'acquire';
  // ask_every_time
  if (riskLevel === 'critical') return 'acquire';
  if (riskLevel === 'high') return 'ask_user';
  if (riskLevel === 'medium') return 'ask_user';
  return 'skip';
}

function buildReasoning(
  riskLevel: RiskLevel,
  preference: WakeLockPreference,
  available: boolean,
  durationMinutes: number,
  sensitivity: string,
): string {
  const parts: string[] = [];

  parts.push(`Task duration: ${durationMinutes} minutes, interruption sensitivity: ${sensitivity}.`);

  if (!available) {
    parts.push('Wake Lock API is not available on this device.');
  } else if (preference === 'never') {
    parts.push('User preference is set to never allow wake lock.');
  } else if (preference === 'allow_agent') {
    parts.push('User preference allows the agent to acquire wake lock autonomously.');
  } else {
    parts.push('User preference is ask_every_time.');
    if (riskLevel === 'critical') {
      parts.push('Risk is critical — recommending wake lock acquisition despite ask_every_time preference.');
    }
  }

  return parts.join(' ');
}

function buildMitigations(durationMinutes: number, riskLevel: RiskLevel): string[] {
  const mitigations: string[] = [];

  if (riskLevel !== 'low') {
    mitigations.push('Save checkpoints at each significant step to enable resumption if interrupted.');
  }

  if (durationMinutes > 30) {
    mitigations.push('Consider using the scheduler for tasks exceeding 30 minutes — scheduled tasks support catch-up and retry policies.');
  }

  if (riskLevel === 'high' || riskLevel === 'critical') {
    mitigations.push('Request wake lock before starting to prevent device sleep during execution.');
  }

  if (mitigations.length === 0) {
    mitigations.push('No special mitigations needed for this task duration and sensitivity.');
  }

  return mitigations;
}

export function createRuntimeAssessLongRunningRiskHandler(
  deps: RuntimeAssessLongRunningRiskDeps,
): ToolHandler {
  return {
    manifest: RUNTIME_ASSESS_LONG_RUNNING_RISK_MANIFEST,
    async execute(args: Record<string, unknown>, _context: ToolExecutionContext): Promise<unknown> {
      const durationMinutes = args.expectedDurationMinutes as number;
      const taskType = args.taskType as string;
      const sensitivity = args.interruptionSensitivity as string;

      const preference = deps.getWakeLockPreference();
      const available = deps.wakeLockAvailable;

      const riskLevel = computeRiskLevel(durationMinutes, sensitivity);
      const recommendation = computeRecommendation(riskLevel, preference, available);
      const reasoning = buildReasoning(riskLevel, preference, available, durationMinutes, sensitivity);
      const mitigations = buildMitigations(durationMinutes, riskLevel);

      return {
        riskLevel,
        wakeLockRecommendation: recommendation,
        wakeLockCurrentlyActive: deps.wakeLockManager.isActive(),
        wakeLockAvailable: available,
        reasoning,
        mitigations,
        resumabilityNote:
          'The runtime supports run checkpoints. If a task is interrupted, it can be resumed from the last checkpoint. ' +
          'Use conversation_compact and memory_write to preserve progress for recovery.',
      };
    },
  };
}
