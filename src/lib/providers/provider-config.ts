export type ProviderVendor = 'openai' | 'gemini' | 'claude';

export interface ProviderModelConfig {
  readonly modelId: string;
  readonly displayName: string;
  readonly maxContextTokens: number;
  readonly supportsVision: boolean;
  readonly supportsFunctionCalling: boolean;
  readonly supportsStructuredOutput: boolean;
  readonly supportsStreaming: boolean;
}

export interface ProviderConfig {
  readonly id: string;
  readonly vendor: ProviderVendor;
  readonly model: ProviderModelConfig;
  readonly apiKeySecretName: string;
  readonly baseUrl?: string;
}

export const DEFAULT_BASE_URLS: Record<ProviderVendor, string> = {
  openai: 'https://api.openai.com/v1',
  gemini: 'https://generativelanguage.googleapis.com/v1beta',
  claude: 'https://api.anthropic.com/v1',
};

export const MODEL_CATALOG: Record<string, ProviderModelConfig> = {
  'gpt-4o': {
    modelId: 'gpt-4o',
    displayName: 'GPT-4o',
    maxContextTokens: 128000,
    supportsVision: true,
    supportsFunctionCalling: true,
    supportsStructuredOutput: true,
    supportsStreaming: true,
  },
  'gpt-4o-mini': {
    modelId: 'gpt-4o-mini',
    displayName: 'GPT-4o Mini',
    maxContextTokens: 128000,
    supportsVision: true,
    supportsFunctionCalling: true,
    supportsStructuredOutput: true,
    supportsStreaming: true,
  },
  'gemini-1.5-pro': {
    modelId: 'gemini-1.5-pro',
    displayName: 'Gemini 1.5 Pro',
    maxContextTokens: 1000000,
    supportsVision: true,
    supportsFunctionCalling: true,
    supportsStructuredOutput: true,
    supportsStreaming: true,
  },
  'gemini-1.5-flash': {
    modelId: 'gemini-1.5-flash',
    displayName: 'Gemini 1.5 Flash',
    maxContextTokens: 1000000,
    supportsVision: true,
    supportsFunctionCalling: true,
    supportsStructuredOutput: true,
    supportsStreaming: true,
  },
  'claude-sonnet-4-20250514': {
    modelId: 'claude-sonnet-4-20250514',
    displayName: 'Claude Sonnet',
    maxContextTokens: 200000,
    supportsVision: true,
    supportsFunctionCalling: true,
    supportsStructuredOutput: true,
    supportsStreaming: true,
  },
  'claude-haiku-3-5-20241022': {
    modelId: 'claude-haiku-3-5-20241022',
    displayName: 'Claude Haiku',
    maxContextTokens: 200000,
    supportsVision: true,
    supportsFunctionCalling: true,
    supportsStructuredOutput: true,
    supportsStreaming: true,
  },
};
