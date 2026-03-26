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
  // --- OpenAI ---
  'gpt-5.4': {
    modelId: 'gpt-5.4',
    displayName: 'GPT-5.4',
    maxContextTokens: 1048576,
    supportsVision: true,
    supportsFunctionCalling: true,
    supportsStructuredOutput: true,
    supportsStreaming: true,
  },
  'gpt-5.4-mini': {
    modelId: 'gpt-5.4-mini',
    displayName: 'GPT-5.4 Mini',
    maxContextTokens: 400000,
    supportsVision: true,
    supportsFunctionCalling: true,
    supportsStructuredOutput: true,
    supportsStreaming: true,
  },
  'gpt-5.4-nano': {
    modelId: 'gpt-5.4-nano',
    displayName: 'GPT-5.4 Nano',
    maxContextTokens: 400000,
    supportsVision: true,
    supportsFunctionCalling: true,
    supportsStructuredOutput: true,
    supportsStreaming: true,
  },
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
  // --- Google Gemini ---
  'gemini-2.5-pro': {
    modelId: 'gemini-2.5-pro',
    displayName: 'Gemini 2.5 Pro',
    maxContextTokens: 1048576,
    supportsVision: true,
    supportsFunctionCalling: true,
    supportsStructuredOutput: true,
    supportsStreaming: true,
  },
  'gemini-2.5-flash': {
    modelId: 'gemini-2.5-flash',
    displayName: 'Gemini 2.5 Flash',
    maxContextTokens: 1048576,
    supportsVision: true,
    supportsFunctionCalling: true,
    supportsStructuredOutput: true,
    supportsStreaming: true,
  },
  'gemini-2.5-flash-lite': {
    modelId: 'gemini-2.5-flash-lite',
    displayName: 'Gemini 2.5 Flash Lite',
    maxContextTokens: 1048576,
    supportsVision: true,
    supportsFunctionCalling: true,
    supportsStructuredOutput: true,
    supportsStreaming: true,
  },
  // --- Anthropic Claude ---
  'claude-opus-4-6': {
    modelId: 'claude-opus-4-6',
    displayName: 'Claude Opus 4.6',
    maxContextTokens: 200000,
    supportsVision: true,
    supportsFunctionCalling: true,
    supportsStructuredOutput: true,
    supportsStreaming: true,
  },
  'claude-sonnet-4-6': {
    modelId: 'claude-sonnet-4-6',
    displayName: 'Claude Sonnet 4.6',
    maxContextTokens: 200000,
    supportsVision: true,
    supportsFunctionCalling: true,
    supportsStructuredOutput: true,
    supportsStreaming: true,
  },
  'claude-haiku-4-5': {
    modelId: 'claude-haiku-4-5',
    displayName: 'Claude Haiku 4.5',
    maxContextTokens: 200000,
    supportsVision: true,
    supportsFunctionCalling: true,
    supportsStructuredOutput: true,
    supportsStreaming: true,
  },
};
