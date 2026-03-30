import { describe, it, expect } from 'vitest';
import { SKILL_LIST_INSTALLED_MANIFEST } from '../skill-list-installed';
import { SKILL_SEARCH_INSTALLED_MANIFEST } from '../skill-search-installed';
import { SKILL_EXECUTE_MANIFEST } from '../skill-execute';

function getItemProperties(manifest: { outputSchema: Record<string, unknown> }): Record<string, unknown> {
  const schema = manifest.outputSchema as any;
  return schema.properties.skills?.items?.properties ?? {};
}

function getTopProperties(manifest: { outputSchema: Record<string, unknown> }): Record<string, unknown> {
  const schema = manifest.outputSchema as any;
  return schema.properties ?? {};
}

describe('skill_list_installed output schema', () => {
  const props = getItemProperties(SKILL_LIST_INSTALLED_MANIFEST);

  it('includes hasViews boolean field', () => {
    expect(props.hasViews).toEqual({ type: 'boolean' });
  });

  it('includes slug string field', () => {
    expect(props.slug).toEqual({ type: 'string' });
  });

  it('includes workspaceSupport string field', () => {
    expect(props.workspaceSupport).toEqual({ type: 'string' });
  });

  it('includes executionMode string field', () => {
    expect(props.executionMode).toEqual({ type: 'string' });
  });

  it('includes bridgeRequirement string field', () => {
    expect(props.bridgeRequirement).toEqual({ type: 'string' });
  });
});

describe('skill_search_installed output schema', () => {
  const props = getItemProperties(SKILL_SEARCH_INSTALLED_MANIFEST);

  it('includes hasViews boolean field', () => {
    expect(props.hasViews).toEqual({ type: 'boolean' });
  });

  it('includes slug string field', () => {
    expect(props.slug).toEqual({ type: 'string' });
  });

  it('includes workspaceSupport string field', () => {
    expect(props.workspaceSupport).toEqual({ type: 'string' });
  });

  it('includes executionMode string field', () => {
    expect(props.executionMode).toEqual({ type: 'string' });
  });

  it('includes bridgeRequirement string field', () => {
    expect(props.bridgeRequirement).toEqual({ type: 'string' });
  });
});

describe('skill_execute output schema', () => {
  const props = getTopProperties(SKILL_EXECUTE_MANIFEST);

  it('includes hasViews boolean field', () => {
    expect(props.hasViews).toEqual({ type: 'boolean' });
  });

  it('includes slug string field', () => {
    expect(props.slug).toEqual({ type: 'string' });
  });

  it('includes workspaceId field', () => {
    expect(props.workspaceId).toEqual({ type: ['string', 'null'] });
  });
});
