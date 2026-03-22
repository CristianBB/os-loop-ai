import type {
  LlmProvider,
  LlmProviderCapabilities,
  LlmTextChunk,
  PlannerContext,
  AgentDecision,
} from '@/types';
import type { ProviderConfig } from '../provider-config';
import { DEFAULT_BASE_URLS } from '../provider-config';
import { ProviderError, classifyHttpError } from '../provider-error';
import { plannerContextToMessages, DECISION_ARRAY_SCHEMA } from '../context-mapper';
import type { NormalizedMessage } from '../context-mapper';
import { parseDecisionsFromJson } from '../response-parser';
import { readSseStream } from '../sse-reader';

// --- Vendor-local types (not exported) ---

interface GeminiContent {
  role: 'user' | 'model';
  parts: GeminiPart[];
}

interface GeminiPart {
  text?: string;
  functionCall?: { name: string; args: Record<string, unknown> };
  functionResponse?: { name: string; response: Record<string, unknown> };
}

interface GeminiStreamChunk {
  candidates: Array<{
    content: { parts: GeminiPart[] };
    finishReason?: string;
  }>;
}

// --- Provider ---

export class GeminiProvider implements LlmProvider {
  readonly id: string;
  readonly name: string;
  readonly capabilities: LlmProviderCapabilities;

  private readonly config: ProviderConfig;
  private readonly getApiKey: () => Promise<string>;
  private readonly baseUrl: string;

  constructor(config: ProviderConfig, getApiKey: () => Promise<string>) {
    this.config = config;
    this.getApiKey = getApiKey;
    this.id = config.id;
    this.name = config.model.displayName;
    this.baseUrl = config.baseUrl ?? DEFAULT_BASE_URLS.gemini;

    this.capabilities = {
      streaming: config.model.supportsStreaming,
      functionCalling: config.model.supportsFunctionCalling,
      vision: config.model.supportsVision,
      maxContextTokens: config.model.maxContextTokens,
    };
  }

  async *generateStream(context: PlannerContext): AsyncGenerator<LlmTextChunk> {
    const apiKey = await this.getApiKey();
    const { systemInstruction, contents } = toGeminiRequest(
      plannerContextToMessages(context),
    );

    const url = `${this.baseUrl}/models/${this.config.model.modelId}:streamGenerateContent?alt=sse&key=${apiKey}`;

    const response = await this.fetchWithErrorHandling(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction,
        contents,
      }),
    });

    if (!response.body) {
      throw new ProviderError({
        code: 'network',
        message: 'Response body is null',
        providerId: this.id,
        vendor: 'gemini',
      });
    }

    let lastDone = false;
    for await (const event of readSseStream(response.body)) {
      const chunk = JSON.parse(event.data) as GeminiStreamChunk;
      const candidate = chunk.candidates?.[0];
      if (!candidate) continue;

      const text = candidate.content?.parts
        ?.map((p) => p.text ?? '')
        .join('') ?? '';
      const done = candidate.finishReason != null;
      lastDone = done;

      if (text || done) {
        yield { content: text, done };
      }
    }

    if (!lastDone) {
      yield { content: '', done: true };
    }
  }

  async generateDecisions(context: PlannerContext): Promise<AgentDecision[]> {
    const apiKey = await this.getApiKey();
    const { systemInstruction, contents } = toGeminiRequest(
      plannerContextToMessages(context),
    );

    const url = `${this.baseUrl}/models/${this.config.model.modelId}:generateContent?key=${apiKey}`;

    const response = await this.fetchWithErrorHandling(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction,
        contents,
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: DECISION_ARRAY_SCHEMA,
        },
      }),
    });

    const body = (await response.json()) as {
      candidates: Array<{ content: { parts: GeminiPart[] } }>;
    };

    const text = body.candidates?.[0]?.content?.parts
      ?.map((p) => p.text ?? '')
      .join('');

    if (!text) {
      throw new ProviderError({
        code: 'invalid_response',
        message: 'No content in Gemini response',
        providerId: this.id,
        vendor: 'gemini',
      });
    }

    return parseDecisionsFromJson(text, this.id);
  }

  private async fetchWithErrorHandling(
    url: string,
    init: RequestInit,
  ): Promise<Response> {
    let response: Response;
    try {
      response = await fetch(url, init);
    } catch (err) {
      throw new ProviderError({
        code: 'network',
        message: `Network error calling Gemini: ${(err as Error).message}`,
        providerId: this.id,
        vendor: 'gemini',
        cause: err,
      });
    }

    if (!response.ok) {
      const bodyText = await response.text();
      const code = classifyHttpError(response.status, bodyText, 'gemini');
      throw new ProviderError({
        code,
        message: `Gemini API error ${response.status}: ${bodyText.slice(0, 500)}`,
        providerId: this.id,
        httpStatus: response.status,
        vendor: 'gemini',
      });
    }

    return response;
  }
}

function toGeminiRequest(normalized: NormalizedMessage[]): {
  systemInstruction: { parts: GeminiPart[] } | undefined;
  contents: GeminiContent[];
} {
  let systemInstruction: { parts: GeminiPart[] } | undefined;
  const contents: GeminiContent[] = [];

  for (const msg of normalized) {
    if (msg.role === 'system') {
      systemInstruction = { parts: [{ text: msg.content }] };
      continue;
    }

    if (msg.role === 'tool_result') {
      if (msg.toolResults && msg.toolResults.length > 0) {
        contents.push({
          role: 'user',
          parts: msg.toolResults.map((tr) => ({
            functionResponse: {
              name: tr.callId,
              response: { result: tr.content },
            },
          })),
        });
      }
      continue;
    }

    const role: 'user' | 'model' = msg.role === 'assistant' ? 'model' : 'user';
    const parts: GeminiPart[] = [];

    if (msg.content) {
      parts.push({ text: msg.content });
    }

    if (msg.toolCalls) {
      for (const tc of msg.toolCalls) {
        parts.push({ functionCall: { name: tc.name, args: tc.args } });
      }
    }

    if (parts.length > 0) {
      contents.push({ role, parts });
    }
  }

  return { systemInstruction, contents };
}
