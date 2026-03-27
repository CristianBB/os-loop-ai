import type {
  BridgeToolRecipeResolveRequest,
  BridgeToolRecipeResolveResponse,
  BridgeToolRecipeResolveSuccess,
  BridgeToolRecipeResolveFailureCode,
} from '@/lib/bridge/contracts';

export type InstallSource = 'recipe' | 'custom';

export interface InstallDecisionDeps {
  isBridgeActive: () => boolean;
  hasRecipeCapability: () => boolean;
  resolveRecipe: (req: BridgeToolRecipeResolveRequest) => Promise<BridgeToolRecipeResolveResponse>;
}

export type InstallDecisionResult =
  | { readonly outcome: 'unavailable'; readonly reason: string }
  | { readonly outcome: 'recipe'; readonly resolvedRecipe: BridgeToolRecipeResolveSuccess['recipe'] }
  | { readonly outcome: 'custom'; readonly reason: string }
  | { readonly outcome: 'error'; readonly failureCode: BridgeToolRecipeResolveFailureCode; readonly message: string };

export async function resolveInstallDecision(
  deps: InstallDecisionDeps,
  request: BridgeToolRecipeResolveRequest,
): Promise<InstallDecisionResult> {
  if (!deps.isBridgeActive()) {
    return { outcome: 'unavailable', reason: 'Bridge must be active for tool installation' };
  }

  if (!deps.hasRecipeCapability()) {
    return { outcome: 'custom', reason: 'Bridge does not have tool_install_recipes capability' };
  }

  const response = await deps.resolveRecipe(request);

  if (response.resolved) {
    return { outcome: 'recipe', resolvedRecipe: response.recipe };
  }

  if (response.reason.code === 'tool_not_found') {
    return { outcome: 'custom', reason: response.reason.message };
  }

  return {
    outcome: 'error',
    failureCode: response.reason.code,
    message: response.reason.message,
  };
}
