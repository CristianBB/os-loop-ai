'use client';

import { useEffect, useState } from 'react';
import { getDatabase } from '@/lib/db/database';
import type { SkillDefinition } from '@/types/skill-definition';
import type { SkillVersion } from '@/types/skill-version';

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
 * Resolves a skill definition and its latest version by definition ID (UUID).
 * No slug-based lookup — uses direct ID resolution only.
 */
export function useSkillResolutionById(skillId: string): SkillResolutionState {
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

        const definition = await db.skillDefinitions.get(skillId);

        if (!definition) {
          if (!cancelled) {
            setState({
              skill: null,
              loading: false,
              error: `Skill "${skillId}" is not installed.`,
            });
          }
          return;
        }

        if (!definition.latestVersionId) {
          if (!cancelled) {
            setState({
              skill: null,
              loading: false,
              error: `Skill "${definition.displayName}" has no published version.`,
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
              error: `Skill version not found for "${definition.displayName}".`,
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
  }, [skillId]);

  return state;
}
