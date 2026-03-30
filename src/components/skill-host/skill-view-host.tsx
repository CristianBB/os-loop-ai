'use client';

import { useEffect, useState, Component } from 'react';
import type { ReactNode, ErrorInfo } from 'react';
import { loadSkillUIModule, getSkillViewComponent } from '@/lib/skills/skill-ui-loader';
import type { SkillUIComponent } from '@/lib/skills/skill-ui-loader';
import type { SkillViewDeclaration } from '@/types/skill-manifest';
import type { SkillUIRuntimeContext } from '@/types/skill-ui-context';
import { useSkillUIContext } from './skill-ui-context-provider';

interface SkillViewHostProps {
  uiModuleSource: string | null;
  views: SkillViewDeclaration[];
  viewId: string;
  cacheKey: string;
  workspaceId?: string;
}

/**
 * Generic host component that loads and renders a skill-provided view.
 *
 * Looks up the requested viewId in the skill's manifest views array,
 * loads the UI module, finds the entry component, and renders it
 * with the SkillUIRuntimeContext.
 */
export function SkillViewHost({
  uiModuleSource,
  views,
  viewId,
  cacheKey,
  workspaceId,
}: SkillViewHostProps) {
  const context = useSkillUIContext();
  const [ViewComponent, setViewComponent] = useState<SkillUIComponent | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);

      const viewDecl = views.find((v) => v.viewId === viewId);
      if (!viewDecl) {
        setError(`Skill does not declare a view with id "${viewId}".`);
        setLoading(false);
        return;
      }

      if (!uiModuleSource) {
        setError('Skill has no UI module. Views are declared but no uiModuleSource is available.');
        setLoading(false);
        return;
      }

      try {
        const mod = await loadSkillUIModule(uiModuleSource, cacheKey);
        const component = getSkillViewComponent(mod, viewDecl.entryComponent);

        if (!component) {
          setError(
            `UI module does not export component "${viewDecl.entryComponent}" for view "${viewId}".`,
          );
          setLoading(false);
          return;
        }

        if (!cancelled) {
          setViewComponent(() => component);
          setLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load skill UI module.');
          setLoading(false);
        }
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [uiModuleSource, views, viewId, cacheKey]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-sm text-muted-foreground">Loading skill view...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center space-y-2">
          <p className="text-sm text-destructive font-medium">Skill View Error</p>
          <p className="text-xs text-muted-foreground max-w-md">{error}</p>
        </div>
      </div>
    );
  }

  if (!ViewComponent) return null;

  return (
    <SkillViewErrorBoundary viewId={viewId}>
      <ViewComponent context={context} workspaceId={workspaceId} />
    </SkillViewErrorBoundary>
  );
}

// --- Error Boundary ---

interface ErrorBoundaryProps {
  viewId: string;
  children: ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

class SkillViewErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(`[SkillViewHost] Error in view "${this.props.viewId}":`, error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="flex items-center justify-center h-full">
          <div className="text-center space-y-2">
            <p className="text-sm text-destructive font-medium">Skill View Crashed</p>
            <p className="text-xs text-muted-foreground max-w-md">
              {this.state.error.message}
            </p>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
