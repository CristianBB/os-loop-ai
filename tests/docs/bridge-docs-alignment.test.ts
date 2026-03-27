import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { BRIDGE_DEFAULT_PORT } from '@/lib/bridge/config/bridge-config';

function load(path: string): string {
  return readFileSync(path, 'utf8');
}

describe('bridge docs alignment', () => {
  it('documents the fixed configurable bridge port and reconnect model consistently', () => {
    const readme = load('README.md');
    const contract = load('docs/osloop-bridge-contract.md');
    const architecture = load('docs/architecture/BRIDGE_SYSTEM_CAPABILITIES.md');

    for (const doc of [readme, contract, architecture]) {
      expect(doc).toContain(String(BRIDGE_DEFAULT_PORT));
      expect(doc).toMatch(/configured port/i);
      expect(doc).toMatch(/auto reconnect/i);
      expect(doc).toMatch(/manual disconnect/i);
    }
  });

  it('does not describe bridge port scanning anymore', () => {
    const contract = load('docs/osloop-bridge-contract.md');

    expect(contract).not.toMatch(/ordered port list/i);
    expect(contract).not.toMatch(/probed in parallel/i);
    expect(contract).not.toMatch(/46321|46322|46323|46324|46325|46326|46327|46328|46329|46330/);
  });
});
