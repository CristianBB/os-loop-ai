/**
 * Approval summary parser and formatter.
 *
 * Extracts structured information from approval gatedAction payloads
 * to render human-readable summaries for system tool operations.
 */

export interface SystemInstallSummary {
  readonly kind: 'system_install';
  readonly toolName: string;
  readonly installMethod: string;
  readonly packageManager: string | null;
  readonly installSource: 'recipe' | 'custom' | null;
}

export interface SystemExecuteSummary {
  readonly kind: 'system_execute';
  readonly command: string;
  readonly args: string[];
  readonly workingDirectory: string | null;
}

export interface GenericSummary {
  readonly kind: 'generic';
}

export type ApprovalSummary = SystemInstallSummary | SystemExecuteSummary | GenericSummary;

export function parseApprovalSummary(
  action: string,
  gatedAction: Record<string, unknown> | null,
): ApprovalSummary {
  if (!gatedAction) {
    return { kind: 'generic' };
  }

  if (action === 'system.install_tool') {
    const displayName = gatedAction.displayName;
    const installMethod = gatedAction.installMethod;
    if (
      typeof displayName !== 'string' ||
      !installMethod ||
      typeof installMethod !== 'object'
    ) {
      return { kind: 'generic' };
    }

    const method = installMethod as Record<string, unknown>;
    if (typeof method.command !== 'string') {
      return { kind: 'generic' };
    }

    return {
      kind: 'system_install',
      toolName: displayName,
      installMethod: method.command as string,
      packageManager: typeof method.packageManager === 'string' ? method.packageManager : null,
      installSource:
        gatedAction.installSource === 'recipe' || gatedAction.installSource === 'custom'
          ? (gatedAction.installSource as 'recipe' | 'custom')
          : null,
    };
  }

  if (action === 'system.execute_command') {
    const command = gatedAction.command;
    const args = gatedAction.args;
    if (typeof command !== 'string' || !Array.isArray(args)) {
      return { kind: 'generic' };
    }

    return {
      kind: 'system_execute',
      command,
      args: args as string[],
      workingDirectory:
        typeof gatedAction.workingDirectory === 'string'
          ? gatedAction.workingDirectory
          : null,
    };
  }

  return { kind: 'generic' };
}

export function formatApprovalTitle(
  summary: ApprovalSummary,
  fallbackAction: string,
): string {
  switch (summary.kind) {
    case 'system_install': {
      const suffix = summary.installSource ? ` (${summary.installSource})` : '';
      return `Install ${summary.toolName}${suffix}`;
    }
    case 'system_execute': {
      const argStr = summary.args.length > 0 ? ` ${summary.args.join(' ')}` : '';
      return `Execute: ${summary.command}${argStr}`;
    }
    case 'generic':
      return fallbackAction;
  }
}
