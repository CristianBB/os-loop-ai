'use client';

import { useEffect, useState } from 'react';
import { getDatabase } from '@/lib/db/database';
import type { SkillDefinition } from '@/types/skill-definition';
import type { SkillVersion } from '@/types/skill-version';

const DEFAULT_WORKSPACE_ID = 'default';

export interface ResolvedSkill {
  definition: SkillDefinition;
  version: SkillVersion;
}

export interface SkillResolutionState {
  skill: ResolvedSkill | null;
  loading: boolean;
  error: string | null;
}

/**
 * Resolves a skill definition and its latest version by slug.
 * Used by the generic skill routes to load the manifest and uiModuleSource.
 */
export function useSkillResolution(skillSlug: string): SkillResolutionState {
  const [state, setState] = useState<SkillResolutionState>({
    skill: null,
    loading: true,
    error: null,
  });

  useEffect(() => {
    let cancelled = false;

    async function resolve() {
      setState({ skill: null, loading: true, error: null });

      try {
        const db = getDatabase();

        const definition = await db.skillDefinitions
          .where('[workspaceId+slug]')
          .equals([DEFAULT_WORKSPACE_ID, skillSlug])
          .first();

        if (!definition) {
          if (!cancelled) {
            setState({
              skill: null,
              loading: false,
              error: `Skill "${skillSlug}" is not installed.`,
            });
          }
          return;
        }

        if (!definition.latestVersionId) {
          if (!cancelled) {
            setState({
              skill: null,
              loading: false,
              error: `Skill "${skillSlug}" has no published version.`,
            });
          }
          return;
        }

        const version = await db.skillVersions.get(definition.latestVersionId);

        if (!version) {
          if (!cancelled) {
            setState({
              skill: null,
              loading: false,
              error: `Skill version not found for "${skillSlug}".`,
            });
          }
          return;
        }

        if (!cancelled) {
          setState({
            skill: {
              definition: definition as SkillDefinition,
              version: version as SkillVersion,
            },
            loading: false,
            error: null,
          });
        }
      } catch (err) {
        if (!cancelled) {
          setState({
            skill: null,
            loading: false,
            error: err instanceof Error ? err.message : 'Failed to resolve skill.',
          });
        }
      }
    }

    void resolve();
    return () => {
      cancelled = true;
    };
  }, [skillSlug]);

  return state;
}
