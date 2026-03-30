'use client';

import { useEffect, useState } from 'react';
import { useBridgeStore } from '@/stores/bridge-store-context';
import { useSettingsStore } from '@/stores/settings-store-context';
import type { BridgeCapabilityName } from '@/lib/bridge/contracts';
import {
  bridgeStatusLabel,
  bridgeStatusColor,
  bridgeStatusDescription,
  activationStateDescription,
} from '@/lib/bridge/bridge-status-display';
import { cn } from '@/lib/ui/cn';
import { CommandWhitelistSection } from './command-whitelist-section';

const ALL_CAPABILITIES: readonly BridgeCapabilityName[] = [
  'mcp_proxy', 'filesystem', 'awake', 'system_info', 'system_tools', 'tool_install_recipes', 'command_permissions', 'tray_mode', 'health', 'version',
];

const CAPABILITY_LABELS: Record<BridgeCapabilityName, string> = {
  mcp_proxy: 'MCP Proxy',
  filesystem: 'Filesystem',
  awake: 'Awake',
  system_info: 'System Info',
  system_tools: 'System Tools',
  tool_install_recipes: 'Install Recipes',
  command_permissions: 'Command Permissions',
  tray_mode: 'Tray Mode',
  health: 'Health',
  version: 'Version',
};

export function BridgeSettingsSection() {
  const bridgeStatus = useBridgeStore((s) => s.bridgeStatus);
  const loading = useBridgeStore((s) => s.loading);
  const activationState = useBridgeStore((s) => s.activationState);
  const bridgeHealth = useBridgeStore((s) => s.bridgeHealth);
  const port = useBridgeStore((s) => s.port);
  const configuredPort = useBridgeStore((s) => s.configuredPort);
  const bridgeConfiguredByUser = useBridgeStore((s) => s.bridgeConfiguredByUser);
  const sessionState = useBridgeStore((s) => s.sessionState);
  const capabilities = useBridgeStore((s) => s.capabilities);
  const error = useBridgeStore((s) => s.error);
  const downloadUrl = useBridgeStore((s) => s.downloadUrl);
  const activate = useBridgeStore((s) => s.activate);
  const manualDisconnect = useBridgeStore((s) => s.manualDisconnect);
  const launchBridge = useBridgeStore((s) => s.launchBridge);

  const settings = useSettingsStore((s) => s.settings);
  const updateBridgePort = useSettingsStore((s) => s.updateBridgePort);

  const resolvedConfiguredPort = settings?.bridgePort ?? configuredPort;
  const [bridgePortDraft, setBridgePortDraft] = useState(String(resolvedConfiguredPort));
  const [bridgePortValidationError, setBridgePortValidationError] = useState<string | null>(null);

  useEffect(() => {
    setBridgePortDraft(String(resolvedConfiguredPort));
    setBridgePortValidationError(null);
  }, [resolvedConfiguredPort]);

  const saveBridgePort = async () => {
    const parsed = Number(bridgePortDraft);
    if (!Number.isInteger(parsed) || parsed < 1024 || parsed > 65535) {
      setBridgePortValidationError('Bridge port must be between 1024 and 65535.');
      return;
    }

    setBridgePortValidationError(null);
    await updateBridgePort(parsed);
  };

  return (
    <div className="space-y-8">
      {/* Section 1: Status */}
      <section className="space-y-4">
        <h3 className="text-sm font-semibold text-foreground">Bridge Status</h3>
        <p className="text-xs text-muted-foreground" data-testid="bridge-activation-description">
          {activationStateDescription(activationState)}
        </p>
        <p className="text-xs text-muted-foreground" data-testid="bridge-status-description">
          {bridgeStatusDescription(bridgeStatus)}
        </p>

        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div>
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
              Status
            </span>
            <div className="mt-1 flex items-center gap-2">
              <span
                data-testid="bridge-status-indicator"
                className={cn('h-2 w-2 rounded-full', bridgeStatusColor(bridgeStatus))}
              />
              <span data-testid="bridge-status-label" className="text-sm font-medium text-foreground">
                {bridgeStatusLabel(bridgeStatus)}
              </span>
            </div>
          </div>

          <div>
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
              Port
            </span>
            <p data-testid="bridge-port" className="mt-1 text-sm text-foreground">
              {port ?? 'Not connected'}
            </p>
          </div>

          <div>
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
              Version
            </span>
            <p data-testid="bridge-version" className="mt-1 text-sm text-foreground">
              {bridgeHealth?.bridgeVersion ?? 'N/A'}
            </p>
          </div>

          <div>
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
              Session
            </span>
            <p data-testid="bridge-session-state" className="mt-1 text-sm text-foreground">
              {sessionState}
            </p>
          </div>
        </div>

        {error && (
          <div role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700">
            {error}
          </div>
        )}
      </section>

      {/* Section 2: Capabilities */}
      <section className="space-y-4">
        <h3 className="text-sm font-semibold text-foreground">Bridge Capabilities</h3>
        <div className="flex flex-wrap gap-2">
          {ALL_CAPABILITIES.map((cap) => {
            const active = capabilities.includes(cap);
            return (
              <span
                key={cap}
                data-testid={`bridge-capability-${cap}`}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium',
                  active
                    ? 'bg-green-500/10 text-green-700'
                    : 'bg-gray-500/10 text-gray-500',
                )}
              >
                <span
                  className={cn(
                    'h-1.5 w-1.5 rounded-full',
                    active ? 'bg-green-500' : 'bg-gray-400',
                  )}
                />
                {CAPABILITY_LABELS[cap]}
              </span>
            );
          })}
        </div>
      </section>

      {/* Section 3: Bridge Port Configuration */}
      <section className="space-y-4">
        <h3 className="text-sm font-semibold text-foreground">Bridge Port Configuration</h3>
        <p className="text-xs text-muted-foreground">
          The bridge connects to localhost on a single configured port (default 47832).
        </p>

        <div className="space-y-2">
          <label
            htmlFor="bridge-port-input"
            className="block text-xs font-semibold text-muted-foreground"
          >
            Bridge Port
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <input
              id="bridge-port-input"
              data-testid="bridge-port-input"
              type="number"
              min={1024}
              max={65535}
              placeholder="47832"
              className="w-48 rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
              value={bridgePortDraft}
              onChange={(e) => {
                setBridgePortDraft(e.target.value);
                if (bridgePortValidationError) {
                  setBridgePortValidationError(null);
                }
              }}
            />
            <button
              type="button"
              className="rounded-md border border-border px-4 py-2 text-sm font-medium text-foreground hover:bg-muted"
              onClick={() => {
                void saveBridgePort();
              }}
            >
              Save Bridge Port
            </button>
          </div>
          <p className="text-xs text-muted-foreground">
            The saved port is used for future bridge detection, handshake, and reconnect attempts.
          </p>
          {bridgePortValidationError && (
            <p data-testid="bridge-port-validation" className="text-sm text-red-700">
              {bridgePortValidationError}
            </p>
          )}
        </div>
      </section>

      {/* Section 4: Actions */}
      <section className="space-y-4">
        <h3 className="text-sm font-semibold text-foreground">Actions</h3>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            disabled={!downloadUrl}
            className="rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed"
            onClick={() => downloadUrl && window.open(downloadUrl, '_blank')}
          >
            Download Bridge
          </button>

          <button
            type="button"
            className="rounded-md border border-border px-4 py-2 text-sm font-medium text-foreground hover:bg-muted"
            onClick={() => launchBridge()}
          >
            Open Bridge
          </button>

          <button
            type="button"
            disabled={loading}
            className="rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed"
            onClick={() => activate()}
          >
            {bridgeConfiguredByUser ? 'Reconnect Bridge' : 'Connect Bridge'}
          </button>

          <button
            type="button"
            disabled={!bridgeConfiguredByUser || activationState === 'manually_disconnected'}
            className="rounded-md border border-border px-4 py-2 text-sm font-medium text-foreground hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed"
            onClick={() => manualDisconnect()}
          >
            Disconnect Bridge
          </button>
        </div>
      </section>

      {/* Section 5: Command Whitelist */}
      <CommandWhitelistSection />
    </div>
  );
}
