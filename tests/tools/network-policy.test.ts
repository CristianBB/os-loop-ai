import { describe, it, expect } from 'vitest';
import { checkNetworkPolicy } from '@/lib/tools/network-policy';
import type { NetworkRequirement } from '@/types';

describe('checkNetworkPolicy', () => {
  const requirements: NetworkRequirement[] = [
    { urlPattern: 'https://api.example.com/*', methods: ['GET'], description: 'Example API' },
  ];

  it('allows exact domain match', () => {
    const result = checkNetworkPolicy('https://api.example.com/data', 'GET', requirements);
    expect(result.allowed).toBe(true);
  });

  it('allows wildcard subdomain match', () => {
    const reqs: NetworkRequirement[] = [
      { urlPattern: 'https://*.github.com/*', methods: ['GET'], description: 'GitHub' },
    ];
    const result = checkNetworkPolicy('https://api.github.com/repos', 'GET', reqs);
    expect(result.allowed).toBe(true);
  });

  it('denies non-matching domain', () => {
    const result = checkNetworkPolicy('https://evil.com/steal', 'GET', requirements);
    expect(result.allowed).toBe(false);
    expect(result.reason).toContain('evil.com');
  });

  it('denies method mismatch', () => {
    const result = checkNetworkPolicy('https://api.example.com/data', 'POST', requirements);
    expect(result.allowed).toBe(false);
  });

  it('matches methods case-insensitively', () => {
    const result = checkNetworkPolicy('https://api.example.com/data', 'get', requirements);
    expect(result.allowed).toBe(true);
  });

  it('denies all when networkRequirements is empty', () => {
    const result = checkNetworkPolicy('https://anything.com', 'GET', []);
    expect(result.allowed).toBe(false);
  });

  it('allows when any requirement matches', () => {
    const reqs: NetworkRequirement[] = [
      { urlPattern: 'https://a.com/*', methods: ['GET'], description: 'A' },
      { urlPattern: 'https://b.com/*', methods: ['GET'], description: 'B' },
    ];
    expect(checkNetworkPolicy('https://b.com/data', 'GET', reqs).allowed).toBe(true);
  });

  it('allows URL with path against domain pattern', () => {
    const result = checkNetworkPolicy(
      'https://api.example.com/v1/users?limit=10',
      'GET',
      requirements,
    );
    expect(result.allowed).toBe(true);
  });

  it('denies invalid URL', () => {
    const result = checkNetworkPolicy('not-a-url', 'GET', requirements);
    expect(result.allowed).toBe(false);
  });

  it('allows pattern without wildcard path suffix for exact domain', () => {
    const reqs: NetworkRequirement[] = [
      { urlPattern: 'https://api.example.com', methods: ['GET'], description: 'Exact' },
    ];
    const result = checkNetworkPolicy('https://api.example.com/data', 'GET', reqs);
    expect(result.allowed).toBe(true);
  });

  it('supports multiple methods in a single requirement', () => {
    const reqs: NetworkRequirement[] = [
      { urlPattern: 'https://api.example.com/*', methods: ['GET', 'POST'], description: 'API' },
    ];
    expect(checkNetworkPolicy('https://api.example.com/data', 'GET', reqs).allowed).toBe(true);
    expect(checkNetworkPolicy('https://api.example.com/data', 'POST', reqs).allowed).toBe(true);
    expect(checkNetworkPolicy('https://api.example.com/data', 'DELETE', reqs).allowed).toBe(false);
  });
});
