export interface GitHubRepoCoordinates {
  owner: string;
  repo: string;
  branch: string;
  skillsDirectory: string;
}

export function parseGitHubRepoUrl(repoUrl: string, branchOverride?: string | null): GitHubRepoCoordinates {
  let url: URL;
  try {
    url = new URL(repoUrl);
  } catch {
    throw new Error(`Invalid URL: ${repoUrl}`);
  }

  if (!url.hostname.includes('github.com')) {
    throw new Error(`Not a GitHub URL: ${repoUrl}`);
  }

  const segments = url.pathname
    .replace(/\.git$/, '')
    .split('/')
    .filter(Boolean);

  if (segments.length < 2) {
    throw new Error(`GitHub URL must include owner and repo: ${repoUrl}`);
  }

  const owner = segments[0];
  const repo = segments[1];
  let branch = 'main';
  let skillsDirectory = 'skills';

  // segments[2] would be 'tree' if a branch is specified
  if (segments[2] === 'tree' && segments.length >= 4) {
    branch = segments[3];
    if (segments.length > 4) {
      skillsDirectory = segments.slice(4).join('/');
    }
  }

  // branchOverride takes precedence — supports branches with slashes (e.g. "user/feature")
  if (branchOverride) {
    branch = branchOverride;
  }

  return { owner, repo, branch, skillsDirectory };
}
