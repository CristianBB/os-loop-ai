'use client';

import { useEffect, useState } from 'react';
import { useBridgeStore } from '@/stores/bridge-store-context';
import type { BridgeToolRecipe } from '@/lib/bridge/contracts';

export function RecipeCatalogPanel() {
  const bridgeStatus = useBridgeStore((s) => s.bridgeStatus);
  const capabilities = useBridgeStore((s) => s.capabilities);
  const getHttpClient = useBridgeStore((s) => s.getHttpClient);

  const [recipes, setRecipes] = useState<readonly BridgeToolRecipe[] | null>(null);
  const [loading, setLoading] = useState(false);

  const bridgeReady =
    bridgeStatus === 'available' && capabilities.includes('tool_install_recipes');

  useEffect(() => {
    if (!bridgeReady) return;
    const client = getHttpClient();
    if (!client) return;

    setLoading(true);
    client
      .listToolRecipes()
      .then((res) => setRecipes(res.recipes))
      .catch(() => setRecipes([]))
      .finally(() => setLoading(false));
  }, [bridgeReady, getHttpClient]);

  if (!bridgeReady) {
    return (
      <div data-testid="recipe-bridge-required" className="rounded-md bg-amber-50 p-4 text-sm text-amber-800">
        Bridge connection with tool_install_recipes capability is required to view install recipes.
      </div>
    );
  }

  if (loading || recipes === null) {
    return (
      <div data-testid="recipe-catalog-loading" className="text-sm text-muted-foreground">
        Loading install recipes...
      </div>
    );
  }

  if (recipes.length === 0) {
    return (
      <div data-testid="recipe-catalog-empty" className="text-sm text-muted-foreground">
        No install recipes available.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {recipes.map((recipe) => (
        <div
          key={recipe.toolId}
          data-testid={`recipe-card-${recipe.toolId}`}
          className="border border-border rounded-lg p-3 space-y-2"
        >
          <div>
            <span className="text-sm font-medium text-foreground">{recipe.displayName}</span>
            <p className="text-xs text-muted-foreground">{recipe.toolId}</p>
          </div>
          <div className="flex flex-wrap gap-1">
            {recipe.supportedPlatforms.map((p) => (
              <span key={p} className="text-xs px-1.5 py-0.5 rounded-full bg-blue-100 text-blue-800">
                {p}
              </span>
            ))}
          </div>
          <div className="flex flex-wrap gap-1">
            {recipe.supportedArchitectures.map((a) => (
              <span key={a} className="text-xs px-1.5 py-0.5 rounded-full bg-gray-100 text-gray-700">
                {a}
              </span>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            {recipe.installMethods.length} install method{recipe.installMethods.length !== 1 ? 's' : ''}
          </p>
        </div>
      ))}
    </div>
  );
}
