'use client';

import { useSettingsStore } from '@/stores/settings-store-context';

export function SyncPreferencesSection() {
  const settings = useSettingsStore((s) => s.settings);
  const updateSyncPreferences = useSettingsStore((s) => s.updateSyncPreferences);
  const updateMarketplacePreferences = useSettingsStore((s) => s.updateMarketplacePreferences);

  if (!settings) return null;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <input
          id="enable-sync"
          type="checkbox"
          checked={settings.syncPreferences.enabled}
          onChange={(e) => void updateSyncPreferences({ enabled: e.target.checked })}
          className="h-4 w-4 rounded border-input"
        />
        <label htmlFor="enable-sync" className="text-sm font-medium text-foreground">
          Enable sync
        </label>
      </div>

      <div className="border-t border-border pt-4">
        <h3 className="text-sm font-semibold text-foreground mb-4">Marketplace</h3>

        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <input
              id="auto-update-installed"
              type="checkbox"
              checked={settings.marketplacePreferences.autoUpdateInstalled}
              onChange={(e) =>
                void updateMarketplacePreferences({ autoUpdateInstalled: e.target.checked })
              }
              className="h-4 w-4 rounded border-input"
            />
            <label htmlFor="auto-update-installed" className="text-sm font-medium text-foreground">
              Auto-update installed skills
            </label>
          </div>

          <div className="flex items-center gap-3">
            <input
              id="allow-prerelease"
              type="checkbox"
              checked={settings.marketplacePreferences.allowPrerelease}
              onChange={(e) =>
                void updateMarketplacePreferences({ allowPrerelease: e.target.checked })
              }
              className="h-4 w-4 rounded border-input"
            />
            <label htmlFor="allow-prerelease" className="text-sm font-medium text-foreground">
              Allow prerelease skills
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}
