import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createHostNetwork } from '@/lib/skills/host/host-network-capability';
import type { HostNetworkDeps } from '@/lib/skills/host/host-network-capability';
import type { SkillNetworkRule } from '@/types/skill-manifest';

function makeRule(urlPattern: string, methods: SkillNetworkRule['methods'], description = 'test rule'): SkillNetworkRule {
  return { urlPattern, methods, description };
}

describe('createHostNetwork', () => {
  let fetchFn: ReturnType<typeof vi.fn>;
  let deps: HostNetworkDeps;

  beforeEach(() => {
    fetchFn = vi.fn().mockResolvedValue(new Response('ok', { status: 200 }));
    deps = {
      networkRules: [
        makeRule('https://api.example.com/*', ['GET', 'POST']),
        makeRule('https://cdn.example.com/assets/*', ['GET']),
      ],
      fetchFn,
    };
  });

  it('allows fetch matching a declared network rule', async () => {
    const network = createHostNetwork(deps);
    const response = await network.fetch('https://api.example.com/data');
    expect(response.status).toBe(200);
    expect(fetchFn).toHaveBeenCalledWith('https://api.example.com/data', undefined);
  });

  it('allows POST to a rule that declares POST', async () => {
    const network = createHostNetwork(deps);
    const init = { method: 'POST', body: '{"key":"value"}' };
    await network.fetch('https://api.example.com/submit', init);
    expect(fetchFn).toHaveBeenCalledWith('https://api.example.com/submit', init);
  });

  it('rejects fetch to undeclared URL', async () => {
    const network = createHostNetwork(deps);
    await expect(
      network.fetch('https://evil.com/steal-data'),
    ).rejects.toThrow('Network request to "https://evil.com/steal-data" with method "GET" is not allowed');
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('rejects fetch with undeclared HTTP method', async () => {
    const network = createHostNetwork(deps);
    await expect(
      network.fetch('https://cdn.example.com/assets/logo.png', { method: 'DELETE' }),
    ).rejects.toThrow('is not allowed by the skill manifest');
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('pattern matching with wildcards works', async () => {
    const network = createHostNetwork(deps);

    // Should match: https://api.example.com/* matches https://api.example.com/deep/nested/path
    await network.fetch('https://api.example.com/deep/nested/path');
    expect(fetchFn).toHaveBeenCalledTimes(1);

    // Should match: https://cdn.example.com/assets/* matches assets/img/logo.png
    await network.fetch('https://cdn.example.com/assets/img/logo.png');
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it('defaults to GET when no method is provided', async () => {
    const network = createHostNetwork(deps);
    await network.fetch('https://api.example.com/data');
    expect(fetchFn).toHaveBeenCalledWith('https://api.example.com/data', undefined);
  });

  it('handles case-insensitive method matching by uppercasing', async () => {
    const network = createHostNetwork(deps);
    // Lowercase 'get' should be uppercased to 'GET' and match
    await network.fetch('https://api.example.com/items', { method: 'get' });
    expect(fetchFn).toHaveBeenCalled();
  });

  it('shows declared rules in error message', async () => {
    const network = createHostNetwork(deps);
    await expect(
      network.fetch('https://unknown.com/api'),
    ).rejects.toThrow('Declared rules:');
  });

  it('rejects when no rules are declared', async () => {
    const network = createHostNetwork({ networkRules: [], fetchFn });
    await expect(
      network.fetch('https://any.com'),
    ).rejects.toThrow('(none)');
  });
});
