import { describe, it, expect } from 'vitest';
import { parseGitHubRepoUrl } from '@/lib/marketplace/github/github-url-parser';

describe('parseGitHubRepoUrl', () => {
  it('parses basic github.com/owner/repo URL', () => {
    const result = parseGitHubRepoUrl('https://github.com/CristianBB/os-loop-skills');
    expect(result).toEqual({
      owner: 'CristianBB',
      repo: 'os-loop-skills',
      branch: 'main',
      skillsDirectory: 'skills',
    });
  });

  it('parses URL with explicit branch', () => {
    const result = parseGitHubRepoUrl('https://github.com/acme/skills-repo/tree/develop');
    expect(result).toEqual({
      owner: 'acme',
      repo: 'skills-repo',
      branch: 'develop',
      skillsDirectory: 'skills',
    });
  });

  it('parses URL with branch and custom skills directory path', () => {
    const result = parseGitHubRepoUrl('https://github.com/acme/skills-repo/tree/main/custom-skills');
    expect(result).toEqual({
      owner: 'acme',
      repo: 'skills-repo',
      branch: 'main',
      skillsDirectory: 'custom-skills',
    });
  });

  it('handles trailing slash', () => {
    const result = parseGitHubRepoUrl('https://github.com/CristianBB/os-loop-skills/');
    expect(result).toEqual({
      owner: 'CristianBB',
      repo: 'os-loop-skills',
      branch: 'main',
      skillsDirectory: 'skills',
    });
  });

  it('handles http:// protocol', () => {
    const result = parseGitHubRepoUrl('http://github.com/CristianBB/os-loop-skills');
    expect(result.owner).toBe('CristianBB');
    expect(result.repo).toBe('os-loop-skills');
  });

  it('throws on non-GitHub URL', () => {
    expect(() => parseGitHubRepoUrl('https://gitlab.com/owner/repo')).toThrow();
  });

  it('throws on URL without repo', () => {
    expect(() => parseGitHubRepoUrl('https://github.com/owner')).toThrow();
  });

  it('throws on malformed URL', () => {
    expect(() => parseGitHubRepoUrl('not-a-url')).toThrow();
  });

  it('parses URL with .git suffix', () => {
    const result = parseGitHubRepoUrl('https://github.com/acme/skills-repo.git');
    expect(result.owner).toBe('acme');
    expect(result.repo).toBe('skills-repo');
  });

  it('parses nested branch path as skills directory', () => {
    const result = parseGitHubRepoUrl('https://github.com/acme/repo/tree/v2/packages/skills');
    expect(result).toEqual({
      owner: 'acme',
      repo: 'repo',
      branch: 'v2',
      skillsDirectory: 'packages/skills',
    });
  });
});
