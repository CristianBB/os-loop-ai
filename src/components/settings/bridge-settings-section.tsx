'use client';

import { useState } from 'react';
import { useBridgeStore } from '@/stores/bridge-store-context';
import { useSettingsStore } from '@/stores/settings-store-context';
import type { BridgeCapabilityName } from '@/lib/bridge/contracts';
import type { BridgeCapabilityPreference } from '@/types/bridge';
import { BRIDGE_EXPLANATION } from '@/lib/bridge/bridge-explanation';
import {
  bridgeStatusLabel,
  bridgeStatusColor,
  bridgeStatusDescription,
} from '@/lib/bridge/bridge-status-display';
import { cn } from '@/lib/ui/cn';
import { SystemToolsPanel } from '@/components/bridge/system-tools-panel';
import { RecipeCatalogPanel } from '@/components/bridge/recipe-catalog-panel';
import { CommandRunsPanel } from '@/components/bridge/command-runs-panel';

const ALL_CAPABILITIES: readonly BridgeCapabilityName[] = [
  'mcp_proxy', 'filesystem', 'awake', 'system_info', 'system_tools', 'tool_install_recipes', 'health', 'version',
];

const CAPABILITY_LABELS: Record<BridgeCapabilityName, string> = {
  mcp_proxy: 'MCP Proxy',
  filesystem: 'Filesystem',
  awake: 'Awake',
  system_info: 'System Info',
  system_tools: 'System Tools',
  tool_install_recipes: 'Install Recipes',
  health: 'Health',
  version: 'Version',
};

const CAPABILITY_DESCRIPTIONS: Record<BridgeCapabilityName, string> = {
  mcp_proxy: 'Proxies MCP server connections through the bridge',
  filesystem: 'Native filesystem access without browser permission prompts',
  awake: 'Prevents the OS from sleeping during long-running tasks',
  system_info: 'Queries OS, shell, and package manager information',
  system_tools: 'Discovers, installs, and manages local developer tools',
  tool_install_recipes: 'Curated tool install recipes for known developer tools',
  health: 'Bridge health and availability monitoring',
  version: 'Bridge version reporting',
};

const ROUTING_DOMAINS = ['mcp', 'awake', 'filesystem'] as const;

const ROUTING_LABELS: Record<(typeof ROUTING_DOMAINS)[number], string> = {
  mcp: 'MCP Routing',
  awake: 'Awake Routing',
  filesystem: 'Filesystem Routing',
};

const PREFERENCE_OPTIONS: { value: BridgeCapabilityPreference; label: string }[] = [
  { value: 'auto', label: 'Auto' },
  { value: 'prefer_bridge', label: 'Prefer Bridge' },
  { value: 'prefer_browser', label: 'Prefer Browser' },
];

export function BridgeSettingsSection() {
  const bridgeStatus = useBridgeStore((s) => s.bridgeStatus);
  const loading = useBridgeStore((s) => s.loading);
  const bridgeHealth = useBridgeStore((s) => s.bridgeHealth);
  const port = useBridgeStore((s) => s.port);
  const sessionState = useBridgeStore((s) => s.sessionState);
  const capabilities = useBridgeStore((s) => s.capabilities);
  const error = useBridgeStore((s) => s.error);
  const downloadUrl = useBridgeStore((s) => s.downloadUrl);
  const scan = useBridgeStore((s) => s.scan);
  const connect = useBridgeStore((s) => s.connect);
  const launchBridge = useBridgeStore((s) => s.launchBridge);
  const focusBridge = useBridgeStore((s) => s.focusBridge);
  const openBridgeSettings = useBridgeStore((s) => s.openBridgeSettings);

  const settings = useSettingsStore((s) => s.settings);
  const updateBridgeCapabilityPreferences = useSettingsStore(
    (s) => s.updateBridgeCapabilityPreferences,
  );

  const [manualPort, setManualPort] = useState<string>('');

  const prefs = settings?.bridgeCapabilityPreferences;

  return (
    <div className="space-y-8">
      {/* Section 1: Status */}
      <section className="space-y-4">
        <h3 className="text-sm font-semibold text-foreground">Bridge Status</h3>
        <p className="text-xs text-muted-foreground">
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
              Discovery Port
            </span>
            <p data-testid="bridge-port" className="mt-1 text-sm text-foreground">
              {port ?? 'Not detected'}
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
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          {ALL_CAPABILITIES.map((cap) => {
            const active = capabilities.includes(cap);
            return (
              <div
                key={cap}
                data-testid={`bridge-capability-${cap}`}
                className="border border-border rounded-lg p-3"
              >
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      'h-2 w-2 rounded-full',
                      active ? 'bg-green-500' : 'bg-gray-400',
                    )}
                  />
                  <span className="text-sm font-medium text-foreground">
                    {CAPABILITY_LABELS[cap]}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  {active ? 'Active' : 'Inactive'}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  {CAPABILITY_DESCRIPTIONS[cap]}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Section 2b: Discovered System Tools */}
      <section className="space-y-4">
        <h3 className="text-sm font-semibold text-foreground">Discovered System Tools</h3>
        <SystemToolsPanel />
      </section>

      {/* Section 2c: Install Recipe Catalog */}
      <section className="space-y-4">
        <h3 className="text-sm font-semibold text-foreground">Install Recipe Catalog</h3>
        <RecipeCatalogPanel />
      </section>

      {/* Section 2d: Command Runs */}
      <section className="space-y-4">
        <h3 className="text-sm font-semibold text-foreground">Command Runs</h3>
        <CommandRunsPanel />
      </section>

      {/* Section 3: Routing Preferences */}
      {prefs && (
        <section className="space-y-4">
          <h3 className="text-sm font-semibold text-foreground">Capability Routing Preferences</h3>
          <p className="text-xs text-muted-foreground">
            Choose whether each capability routes through the bridge or the browser.
          </p>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {ROUTING_DOMAINS.map((domain) => (
              <div key={domain}>
                <label
                  htmlFor={`bridge-pref-${domain}`}
                  className="block text-xs font-semibold text-muted-foreground mb-1"
                >
                  {ROUTING_LABELS[domain]}
                </label>
                <select
                  id={`bridge-pref-${domain}`}
                  data-testid={`bridge-pref-${domain}`}
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
                  value={prefs[domain]}
                  onChange={(e) =>
                    updateBridgeCapabilityPreferences({
                      [domain]: e.target.value as BridgeCapabilityPreference,
                    })
                  }
                >
                  {PREFERENCE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Section 4: Discovery Configuration */}
      <section className="space-y-4">
        <h3 className="text-sm font-semibold text-foreground">Discovery Configuration</h3>
        <p className="text-xs text-muted-foreground">
          The bridge is discovered by probing localhost on ports 46321&ndash;46330.
        </p>

        {process.env.NODE_ENV === 'development' && (
          <div className="space-y-2">
            <label
              htmlFor="bridge-manual-port"
              className="block text-xs font-semibold text-muted-foreground"
            >
              Manual Port Override (dev only)
            </label>
            <input
              id="bridge-manual-port"
              data-testid="bridge-manual-port-input"
              type="number"
              min={1}
              max={65535}
              placeholder="e.g. 46321"
              className="w-48 rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
              value={manualPort}
              onChange={(e) => setManualPort(e.target.value)}
            />
            {manualPort && (
              <p className="text-xs text-yellow-600">
                Manual port override active (dev only)
              </p>
            )}
          </div>
        )}
      </section>

      {/* Section 5: Actions */}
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
            disabled={bridgeStatus !== 'available'}
            className="rounded-md border border-border px-4 py-2 text-sm font-medium text-foreground hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed"
            onClick={() => focusBridge()}
          >
            Focus Bridge
          </button>

          <button
            type="button"
            disabled={bridgeStatus !== 'available'}
            className="rounded-md border border-border px-4 py-2 text-sm font-medium text-foreground hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed"
            onClick={() => openBridgeSettings()}
          >
            Open Bridge Settings
          </button>

          <button
            type="button"
            className="rounded-md border border-border px-4 py-2 text-sm font-medium text-foreground hover:bg-muted"
            onClick={() => scan()}
          >
            {loading ? 'Scanning...' : 'Retry Detection'}
          </button>

          <button
            type="button"
            disabled={port === null}
            className="rounded-md border border-border px-4 py-2 text-sm font-medium text-foreground hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed"
            onClick={() => connect()}
          >
            Retry Handshake
          </button>
        </div>
      </section>

      {/* Section 6: About */}
      <section className="space-y-4">
        <h3 className="text-sm font-semibold text-foreground">About the Bridge</h3>
        <p className="text-sm text-muted-foreground">{BRIDGE_EXPLANATION.whatItIs}</p>
        <ul className="list-disc pl-5 space-y-1">
          {BRIDGE_EXPLANATION.whenUseful.map((item, i) => (
            <li key={i} className="text-sm text-muted-foreground">{item}</li>
          ))}
        </ul>
        {downloadUrl && (
          <p className="text-xs text-muted-foreground break-all">{downloadUrl}</p>
        )}
      </section>

      {/* Section 7: System Capabilities */}
      <section className="space-y-4">
        <h3 className="text-sm font-semibold text-foreground">System Capabilities</h3>
        <p className="text-sm text-muted-foreground">{BRIDGE_EXPLANATION.systemToolCapabilities}</p>
        <p className="text-sm text-muted-foreground">{BRIDGE_EXPLANATION.authorizationNote}</p>
      </section>
    </div>
  );
}
