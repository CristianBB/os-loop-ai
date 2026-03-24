import type { SkillOAuthDefinition, OAuthGrantType } from '@/types';

export interface WellKnownOAuthProvider {
  providerId: string;
  displayName: string;
  authorizationUrl: string;
  tokenUrl: string;
  defaultScopes: string[];
  pkceRequired: boolean;
  defaultGrantType: OAuthGrantType;
  defaultRedirectPath: string;
  defaultClientIdBinding: string;
  aliases: string[];
}

export interface OAuthEnrichmentResult {
  definition: Partial<SkillOAuthDefinition>;
  resolved: boolean;
  missingFields: string[];
}

const REQUIRED_OAUTH_FIELDS: (keyof SkillOAuthDefinition)[] = [
  'providerId',
  'displayName',
  'grantType',
  'authorizationUrl',
  'tokenUrl',
  'scopes',
  'pkceRequired',
  'clientIdBinding',
  'redirectPath',
];

const WELL_KNOWN_PROVIDERS: readonly WellKnownOAuthProvider[] = Object.freeze([
  {
    providerId: 'google',
    displayName: 'Google',
    authorizationUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    defaultScopes: ['openid', 'email', 'profile'],
    pkceRequired: true,
    defaultGrantType: 'authorization_code' as OAuthGrantType,
    defaultRedirectPath: '/oauth/callback/google',
    defaultClientIdBinding: 'GOOGLE_CLIENT_ID',
    aliases: ['gmail', 'google-drive', 'gdrive', 'gcp', 'youtube', 'google-calendar', 'googleapis.com', 'accounts.google.com', 'oauth2.googleapis.com'],
  },
  {
    providerId: 'github',
    displayName: 'GitHub',
    authorizationUrl: 'https://github.com/login/oauth/authorize',
    tokenUrl: 'https://github.com/login/oauth/access_token',
    defaultScopes: ['repo', 'read:user'],
    pkceRequired: false,
    defaultGrantType: 'authorization_code' as OAuthGrantType,
    defaultRedirectPath: '/oauth/callback/github',
    defaultClientIdBinding: 'GITHUB_CLIENT_ID',
    aliases: ['gh', 'github.com', 'api.github.com'],
  },
  {
    providerId: 'microsoft',
    displayName: 'Microsoft',
    authorizationUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
    tokenUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    defaultScopes: ['openid', 'profile', 'email', 'User.Read'],
    pkceRequired: true,
    defaultGrantType: 'authorization_code' as OAuthGrantType,
    defaultRedirectPath: '/oauth/callback/microsoft',
    defaultClientIdBinding: 'MICROSOFT_CLIENT_ID',
    aliases: ['azure', 'outlook', 'microsoft365', 'ms-graph', 'onedrive', 'teams', 'login.microsoftonline.com', 'graph.microsoft.com'],
  },
  {
    providerId: 'slack',
    displayName: 'Slack',
    authorizationUrl: 'https://slack.com/oauth/v2/authorize',
    tokenUrl: 'https://slack.com/api/oauth.v2.access',
    defaultScopes: ['channels:read', 'chat:write'],
    pkceRequired: false,
    defaultGrantType: 'authorization_code' as OAuthGrantType,
    defaultRedirectPath: '/oauth/callback/slack',
    defaultClientIdBinding: 'SLACK_CLIENT_ID',
    aliases: ['slack.com', 'api.slack.com'],
  },
  {
    providerId: 'spotify',
    displayName: 'Spotify',
    authorizationUrl: 'https://accounts.spotify.com/authorize',
    tokenUrl: 'https://accounts.spotify.com/api/token',
    defaultScopes: ['user-read-private', 'user-read-email'],
    pkceRequired: true,
    defaultGrantType: 'authorization_code' as OAuthGrantType,
    defaultRedirectPath: '/oauth/callback/spotify',
    defaultClientIdBinding: 'SPOTIFY_CLIENT_ID',
    aliases: ['spotify.com', 'accounts.spotify.com', 'api.spotify.com'],
  },
  {
    providerId: 'dropbox',
    displayName: 'Dropbox',
    authorizationUrl: 'https://www.dropbox.com/oauth2/authorize',
    tokenUrl: 'https://api.dropboxapi.com/oauth2/token',
    defaultScopes: ['files.metadata.read', 'files.content.read'],
    pkceRequired: true,
    defaultGrantType: 'authorization_code' as OAuthGrantType,
    defaultRedirectPath: '/oauth/callback/dropbox',
    defaultClientIdBinding: 'DROPBOX_CLIENT_ID',
    aliases: ['dropbox.com', 'api.dropboxapi.com'],
  },
  {
    providerId: 'twitter',
    displayName: 'Twitter / X',
    authorizationUrl: 'https://twitter.com/i/oauth2/authorize',
    tokenUrl: 'https://api.twitter.com/2/oauth2/token',
    defaultScopes: ['tweet.read', 'users.read'],
    pkceRequired: true,
    defaultGrantType: 'authorization_code' as OAuthGrantType,
    defaultRedirectPath: '/oauth/callback/twitter',
    defaultClientIdBinding: 'TWITTER_CLIENT_ID',
    aliases: ['x', 'x.com', 'twitter.com', 'api.twitter.com', 'api.x.com'],
  },
  {
    providerId: 'discord',
    displayName: 'Discord',
    authorizationUrl: 'https://discord.com/api/oauth2/authorize',
    tokenUrl: 'https://discord.com/api/oauth2/token',
    defaultScopes: ['identify', 'email'],
    pkceRequired: false,
    defaultGrantType: 'authorization_code' as OAuthGrantType,
    defaultRedirectPath: '/oauth/callback/discord',
    defaultClientIdBinding: 'DISCORD_CLIENT_ID',
    aliases: ['discord.com', 'discord-bot', 'discordapp.com'],
  },
  {
    providerId: 'facebook',
    displayName: 'Facebook / Meta',
    authorizationUrl: 'https://www.facebook.com/v19.0/dialog/oauth',
    tokenUrl: 'https://graph.facebook.com/v19.0/oauth/access_token',
    defaultScopes: ['public_profile', 'email'],
    pkceRequired: false,
    defaultGrantType: 'authorization_code' as OAuthGrantType,
    defaultRedirectPath: '/oauth/callback/facebook',
    defaultClientIdBinding: 'FACEBOOK_CLIENT_ID',
    aliases: ['meta', 'instagram', 'facebook.com', 'graph.facebook.com'],
  },
  {
    providerId: 'linkedin',
    displayName: 'LinkedIn',
    authorizationUrl: 'https://www.linkedin.com/oauth/v2/authorization',
    tokenUrl: 'https://www.linkedin.com/oauth/v2/accessToken',
    defaultScopes: ['openid', 'profile', 'email'],
    pkceRequired: false,
    defaultGrantType: 'authorization_code' as OAuthGrantType,
    defaultRedirectPath: '/oauth/callback/linkedin',
    defaultClientIdBinding: 'LINKEDIN_CLIENT_ID',
    aliases: ['linkedin.com', 'api.linkedin.com'],
  },
  {
    providerId: 'notion',
    displayName: 'Notion',
    authorizationUrl: 'https://api.notion.com/v1/oauth/authorize',
    tokenUrl: 'https://api.notion.com/v1/oauth/token',
    defaultScopes: ['read_content', 'update_content'],
    pkceRequired: false,
    defaultGrantType: 'authorization_code' as OAuthGrantType,
    defaultRedirectPath: '/oauth/callback/notion',
    defaultClientIdBinding: 'NOTION_CLIENT_ID',
    aliases: ['notion.so', 'api.notion.com'],
  },
  {
    providerId: 'atlassian',
    displayName: 'Atlassian',
    authorizationUrl: 'https://auth.atlassian.com/authorize',
    tokenUrl: 'https://auth.atlassian.com/oauth/token',
    defaultScopes: ['read:jira-work', 'read:jira-user'],
    pkceRequired: true,
    defaultGrantType: 'authorization_code' as OAuthGrantType,
    defaultRedirectPath: '/oauth/callback/atlassian',
    defaultClientIdBinding: 'ATLASSIAN_CLIENT_ID',
    aliases: ['jira', 'confluence', 'bitbucket', 'auth.atlassian.com', 'api.atlassian.com'],
  },
  {
    providerId: 'zoom',
    displayName: 'Zoom',
    authorizationUrl: 'https://zoom.us/oauth/authorize',
    tokenUrl: 'https://zoom.us/oauth/token',
    defaultScopes: ['user:read', 'meeting:read'],
    pkceRequired: false,
    defaultGrantType: 'authorization_code' as OAuthGrantType,
    defaultRedirectPath: '/oauth/callback/zoom',
    defaultClientIdBinding: 'ZOOM_CLIENT_ID',
    aliases: ['zoom.us', 'api.zoom.us'],
  },
  {
    providerId: 'stripe',
    displayName: 'Stripe',
    authorizationUrl: 'https://connect.stripe.com/oauth/authorize',
    tokenUrl: 'https://connect.stripe.com/oauth/token',
    defaultScopes: ['read_write'],
    pkceRequired: false,
    defaultGrantType: 'authorization_code' as OAuthGrantType,
    defaultRedirectPath: '/oauth/callback/stripe',
    defaultClientIdBinding: 'STRIPE_CLIENT_ID',
    aliases: ['stripe.com', 'api.stripe.com', 'connect.stripe.com'],
  },
  {
    providerId: 'twitch',
    displayName: 'Twitch',
    authorizationUrl: 'https://id.twitch.tv/oauth2/authorize',
    tokenUrl: 'https://id.twitch.tv/oauth2/token',
    defaultScopes: ['user:read:email'],
    pkceRequired: false,
    defaultGrantType: 'authorization_code' as OAuthGrantType,
    defaultRedirectPath: '/oauth/callback/twitch',
    defaultClientIdBinding: 'TWITCH_CLIENT_ID',
    aliases: ['twitch.tv', 'id.twitch.tv', 'api.twitch.tv'],
  },
]);

function extractDomain(text: string): string | null {
  try {
    const url = new URL(text);
    return url.hostname.toLowerCase();
  } catch {
    return null;
  }
}

export function resolveOAuthProvider(hint: string): WellKnownOAuthProvider | null {
  if (!hint || hint.trim().length === 0) return null;

  const normalized = hint.trim().toLowerCase();

  // Match by exact providerId
  for (const provider of WELL_KNOWN_PROVIDERS) {
    if (provider.providerId === normalized) return { ...provider };
  }

  // Match by alias
  for (const provider of WELL_KNOWN_PROVIDERS) {
    if (provider.aliases.some((a) => a.toLowerCase() === normalized)) {
      return { ...provider };
    }
  }

  // Try extracting domain from URL-like hint
  const domain = extractDomain(hint);
  if (domain) {
    for (const provider of WELL_KNOWN_PROVIDERS) {
      if (provider.aliases.some((a) => domain.includes(a.toLowerCase()) || a.toLowerCase().includes(domain))) {
        return { ...provider };
      }
    }
  }

  return null;
}

export function enrichOAuthDefinition(
  partial: Partial<SkillOAuthDefinition>,
  hint?: string,
): OAuthEnrichmentResult {
  const definition: Partial<SkillOAuthDefinition> = { ...partial };

  // Determine the best hint for provider resolution
  const resolveHint =
    definition.providerId ||
    hint ||
    (definition.authorizationUrl ? definition.authorizationUrl : undefined) ||
    (definition.tokenUrl ? definition.tokenUrl : undefined);

  const provider = resolveHint ? resolveOAuthProvider(resolveHint) : null;

  if (provider) {
    if (!definition.providerId) definition.providerId = provider.providerId;
    if (!definition.displayName) definition.displayName = provider.displayName;
    if (!definition.grantType) definition.grantType = provider.defaultGrantType;
    if (!definition.authorizationUrl) definition.authorizationUrl = provider.authorizationUrl;
    if (!definition.tokenUrl) definition.tokenUrl = provider.tokenUrl;
    if (!definition.scopes || definition.scopes.length === 0) definition.scopes = [...provider.defaultScopes];
    if (definition.pkceRequired === undefined) definition.pkceRequired = provider.pkceRequired;
    if (!definition.clientIdBinding) definition.clientIdBinding = provider.defaultClientIdBinding;
    if (!definition.redirectPath) definition.redirectPath = provider.defaultRedirectPath;
  }

  const missingFields: string[] = [];
  for (const field of REQUIRED_OAUTH_FIELDS) {
    const value = definition[field];
    if (value === undefined || value === null || value === '') {
      missingFields.push(field);
    } else if (field === 'scopes' && Array.isArray(value) && value.length === 0) {
      missingFields.push(field);
    }
  }

  return {
    definition,
    resolved: missingFields.length === 0,
    missingFields,
  };
}

const FIELD_QUESTION_MAP: Record<string, (provider: string) => string> = {
  providerId: (p) => `What is the OAuth provider identifier for "${p}"?`,
  displayName: (p) => `What display name should be shown for the "${p}" OAuth provider?`,
  authorizationUrl: (p) => `What is the OAuth authorization URL for "${p}"?`,
  tokenUrl: (p) => `What is the OAuth token endpoint URL for "${p}"?`,
  scopes: (p) => `What OAuth scopes should be requested for "${p}"?`,
  clientIdBinding: (p) => `What vault binding name should be used for the "${p}" client ID?`,
  grantType: (p) => `What OAuth grant type does "${p}" use (authorization_code or client_credentials)?`,
  pkceRequired: (p) => `Does the "${p}" OAuth provider require PKCE?`,
  redirectPath: (p) => `What redirect path should be used for the "${p}" OAuth callback?`,
};

export function buildOAuthQuestions(missingFields: string[], providerHint: string): string[] {
  return missingFields
    .map((field) => {
      const questionFn = FIELD_QUESTION_MAP[field];
      if (questionFn) return questionFn(providerHint);
      return `What is the value for "${field}" for the "${providerHint}" OAuth provider?`;
    });
}
