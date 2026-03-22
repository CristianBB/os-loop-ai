'use client';

import { useSettingsStore } from '@/stores/settings-store-context';

const THEMES = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' },
] as const;

export function UiPreferencesSection() {
  const settings = useSettingsStore((s) => s.settings);
  const updateUiPreferences = useSettingsStore((s) => s.updateUiPreferences);

  if (!settings) return null;

  return (
    <div className="space-y-6">
      <div>
        <label htmlFor="theme" className="block text-sm font-medium text-foreground">
          Theme
        </label>
        <select
          id="theme"
          value={settings.uiPreferences.theme}
          onChange={(e) =>
            void updateUiPreferences({
              theme: e.target.value as 'light' | 'dark' | 'system',
            })
          }
          className="mt-1 block w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
        >
          {THEMES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
      </div>

      <div className="flex items-center gap-3">
        <input
          id="compact-mode"
          type="checkbox"
          checked={settings.uiPreferences.compactMode}
          onChange={(e) => void updateUiPreferences({ compactMode: e.target.checked })}
          className="h-4 w-4 rounded border-input"
        />
        <label htmlFor="compact-mode" className="text-sm font-medium text-foreground">
          Compact mode
        </label>
      </div>
    </div>
  );
}
