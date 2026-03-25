'use client';

import { useMemo, useState } from 'react';
import { useVaultStore } from '@/stores/vault-store-context';
import { Button } from '@/components/ui/button';
import { CreateBindingDialog } from './create-binding-dialog';
import type { SkillRequiredBinding, UUIDv7 } from '@/types';

interface BindingSetupStatusProps {
  skillId: UUIDv7;
  requiredBindings: SkillRequiredBinding[];
}

interface BindingStatus {
  binding: SkillRequiredBinding;
  configured: boolean;
}

export function BindingSetupStatus({ skillId, requiredBindings }: BindingSetupStatusProps) {
  const bindings = useVaultStore((s) => s.bindings);
  const [configureBinding, setConfigureBinding] = useState<SkillRequiredBinding | null>(null);

  const statuses = useMemo<BindingStatus[]>(() => {
    return requiredBindings.map((rb) => {
      const match = bindings.find(
        (b) => b.targetType === 'skill' && b.targetId === skillId && b.scope === rb.scope && b.revokedAt === null,
      );
      return { binding: rb, configured: !!match };
    });
  }, [requiredBindings, bindings, skillId]);

  const configuredCount = statuses.filter((s) => s.configured).length;
  const requiredMissing = statuses.filter((s) => !s.configured && s.binding.required);
  const allConfigured = requiredMissing.length === 0;

  return (
    <div className="rounded-lg border p-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">Vault Bindings</h3>
        <span className={`text-xs ${allConfigured ? 'text-green-600' : 'text-amber-600'}`}>
          {configuredCount} of {statuses.length} configured
        </span>
      </div>

      {!allConfigured && (
        <p className="mt-1 text-xs text-amber-600" data-testid="missing-warning">
          {requiredMissing.length} required {requiredMissing.length === 1 ? 'binding' : 'bindings'} missing — this skill cannot run until configured.
        </p>
      )}

      <ul className="mt-3 space-y-2">
        {statuses.map((status) => (
          <li key={status.binding.scope} className="flex items-start gap-2 text-xs">
            <span
              className={`mt-0.5 inline-block h-2.5 w-2.5 shrink-0 rounded-full ${
                status.configured
                  ? 'bg-green-500'
                  : status.binding.required
                    ? 'bg-red-500'
                    : 'bg-gray-400'
              }`}
              data-testid={`binding-indicator-${status.binding.scope}`}
            />
            <div className="flex-1">
              <div className="flex items-center gap-2">
                <span className="font-medium">{status.binding.name}</span>
                <span className="text-muted-foreground">[{status.binding.scope}]</span>
                {!status.binding.required && (
                  <span className="text-muted-foreground">(optional)</span>
                )}
              </div>
              {status.binding.description && (
                <p className="text-muted-foreground">{status.binding.description}</p>
              )}
              <span
                className={`${status.configured ? 'text-green-600' : status.binding.required ? 'text-red-600' : 'text-muted-foreground'}`}
                data-testid={`binding-status-${status.binding.scope}`}
              >
                {status.configured
                  ? 'Configured'
                  : status.binding.required
                    ? 'Missing'
                    : 'Not configured'}
              </span>
              {!status.configured && (
                <Button
                  variant="link"
                  size="sm"
                  className="ml-1 h-auto p-0 text-xs"
                  onClick={() => setConfigureBinding(status.binding)}
                >
                  Configure
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>

      {configureBinding && (
        <CreateBindingDialog
          open
          onClose={() => setConfigureBinding(null)}
          skillId={skillId}
          bindingName={configureBinding.name}
          bindingScope={configureBinding.scope}
          bindingDescription={configureBinding.description}
        />
      )}
    </div>
  );
}
